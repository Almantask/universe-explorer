import { Vector3 } from 'three';
import { Crystal, Motion, type Act, type AtomLook, type CrystalData, type Cut, type Filling, type Laid, type Life, type ScannedData, type Skin, type Stir } from '@universe/layers';
import type { SourceKey } from './credits';
import CRYSTALS from './crystals.json';
import type { Truth } from './details';
import MOLECULES from './molecules.json';
import { BEATS, BENDS, CARRIES, CHANCES, CRAWLS, CROWDS, DRIFTS, FILTERS, FLICKERS, FREES, GLASS_TREMBLES, GROWS, HOPS, INHALES, JIGGLES, JOSTLES, LIVES, OPENS, PULLS, PULSES, PUSHED_ABOUT, PUSHES, PUSHES_DROPLETS, RACES, RELEASES, ROTS, RUNS, RUNS_THROUGH, RUSHES, SENDS, SHINES, SLIDES, SLIPS, SOAKS, SPINS, SPROUTS, SQUEEZES, SQUIRMS, STORES, STRAYS, STREAMS, STUCK, SWEEPS, SWIMS, THROBS, TREMBLES, TREMBLES_IN_WATER, TUGS, TUMBLES, WEAVES, type Movement } from './movements';
import ORGANS from './organs.json';
import type { PartKind } from './particles';
import PICTURES from './pictures.json';
import VIBRATIONS from './vibrations.json';

/**
 * Things to zoom into, around a homestead that is made up, and so are they. What
 * they are made of was measured, as far as anybody has.
 */
export type ThingName =
  | 'salt' | 'sand' | 'iron' | 'rock' | 'glass' | 'concrete' | 'leaf' | 'grass' | 'petal' | 'hair'
  | 'blood' | 'white' | 'barrel' | 'fence' | 'heap' | 'panel' | 'brain' | 'heart' | 'lung' | 'kidney' | 'apple';

/** What stands on one spot of the ground. Some carry more than one thing. */
export type StandName = 'table' | 'sandpit' | 'gate' | 'path' | 'frame' | 'tree' | 'bed' | 'tub' | 'posts' | 'bin' | 'rack' | 'bench';
export const STANDS: readonly StandName[] = ['table', 'sandpit', 'gate', 'path', 'frame', 'tree', 'bed', 'tub', 'posts', 'bin', 'rack', 'bench'];

/** What there is to see from one distance to the next, on the way in. */
export interface Step {
  /** It starts here, as log10 of metres from the middle of the opening. */
  from: number;
  /** What to call the place, if not after its frame. */
  place?: string;
  truth: Truth;
  note: string;
  /** Who measured what is on the screen, if anybody. */
  sources: SourceKey[];
  /** What moves there, if anything does. */
  motion?: Movement;
  /** Why nothing does otherwise. */
  still?: string;
}

export interface ThingFacts {
  name: ThingName;
  /** On its label, and in the search box. */
  label: string;
  /** How it reads in a sentence. */
  title: string;
  stand: StandName;
  /** What the frames inside it are called: around the grain, the grain, and in between its atoms. */
  places: [string, string, string];
  steps: Step[];
  crystal: Crystal;
  /** How its atoms wander off, if it is a liquid. */
  film?: string;
  /** It was scanned as a whole. Its shape and the picture of its cut are files too. */
  scan?: ScannedData;
  /** How they swing, if there are too many for that to be here from the start. */
  swings?: string;
  /** What light does to it: its energy hops from one green molecule to the next, or sets electrons free. */
  light?: 'hops' | 'frees';
  /** The middle of the opening, from the spot on the ground where the thing stands, in metres. */
  spot: Vector3;
  /** Which way out of the surface is, in the axes of the garden. What is slanted lies between the two. */
  outward: 'up' | 'front' | 'slanted';
  /** It is only millimetres away from this other thing, which has the same surroundings. That one has to come first. */
  beside?: ThingName;
  /** How near one has to be to be at this opening and not at the one beside it, as a share of the usual distance. */
  close?: number;
  /** How far below the surface the middle of the opening is, in micrometres. */
  depth: number;
  skin?: Skin;
  /** On the walls of the opening, from the widest to the narrowest, in micrometres. */
  pictures: { file: string; width: number }[];
  /** What moves on each of them, if anything. */
  stirs?: (Stir | null)[];
  /** What went on in each of them while it was alive or in use. */
  acts?: (Act | null)[];
  /** How all of it moved while it was alive, if it was scanned as a whole. */
  life?: Life;
  /** How each picture lies on the walls, where it differs from others. */
  laid?: (Laid | null)[];
  /** What is inside is wet, and shines. */
  wet?: boolean;
  /** How wide the meshes of light are that the waves on the water throw on it, in micrometres. */
  ripples?: number;
  /** How it breaks, which shows on the walls of the opening wherever there is no picture. */
  cut?: Cut;
  /** Molecules that fill all of it. */
  filling?: Filling;
  /** The widest picture is there from afar, because what is around it was drawn to look like it. */
  vivid?: boolean;
  /** The pictures were made without light, and so they show more than one could see with it. */
  beyondLight?: boolean;
  /** Half the size of the box to walk around, in metres, and where its middle is. None if it can be stepped over. */
  box: { half: Vector3; middle: Vector3 } | null;
  /** Where to click it, if that is not the box. */
  grab?: { half: Vector3; middle: Vector3 };
  /** Where its label goes, in metres above the ground. */
  height: number;
  /** For the card about it. */
  about: string;
  facts: [string, string][];
  /** What two neighbouring atoms are, and how far apart in nanometres if that is not the shortest distance there is. */
  pair: [string, number?];
  /** How the places of the atoms are known, to follow after a full stop. */
  known: string;
  /** Whether they are where they are in another piece of the same thing, or in something else. */
  truth: Truth;
  /** Whom to credit for the atoms: a name and a page, or just one of the sources. */
  measured: { source: SourceKey; name?: string; page?: string };
  /** What an atom does here, by element, and by the part it belongs to if there is one. */
  roles: Record<string, string>;
  /** Other words to find it by. */
  also: string[];
}

/** What to say about the view from this far, as log10 of metres. */
export const stepAt = ({ steps }: Pick<ThingFacts, 'steps'>, log: number): Step => steps.filter(({ from }) => log <= from).at(-1)!;

/** The same inside an atom, which nobody has ever seen. The electrons are worked out, and the rest is an illustration of something that was measured. */
export const INSIDE_STEPS: Record<PartKind | 'atom', Step> = {
  atom: {
    from: -9.5,
    truth: 'simulated',
    note: 'The ball was only a convention. This is the cloud of the electrons, worked out with quantum mechanics for this kind of atom. Those that hold it to other atoms point at the neighbours that are there, in a simplified way. The nucleus is in the middle, drawn far larger than it is. The colours are made up.',
    sources: ['electronWaves'],
    motion: CHANCES,
  },
  nucleus: {
    from: -12,
    truth: 'illustration',
    note: 'The nucleus holds nearly all the weight, in protons (red) and neutrons (blue). How many there are was measured, and also that they get thinner towards the outside, without an edge. Their colours and how they lie are made up.',
    sources: ['isotopes', 'protonSize'],
    motion: RUSHES,
  },
  proton: {
    from: -14.5,
    truth: 'illustration',
    note: 'A proton is about as wide as this was measured to be. Two up quarks and a down quark are in it, held by gluons. They glow here as a string in the shape of a Y, which is what computers find. Nobody can see any of it: the rest is a picture of an idea.',
    sources: ['protonSize', 'protonInside', 'gluonString'],
    motion: RACES,
  },
  neutron: {
    from: -14.5,
    truth: 'illustration',
    note: 'A neutron is about as wide as a proton. Two down quarks and an up quark are in it, held by gluons. They glow here as a string in the shape of a Y, which is what computers find. Nobody can see any of it: the rest is a picture of an idea.',
    sources: ['protonInside', 'gluonString'],
    motion: RACES,
  },
  quark: {
    from: -15.9,
    truth: 'illustration',
    note: 'A quark. No experiment has found a size, or anything inside. If it has a size, it is smaller than the ball around it. Nobody has looked any closer, so this is where the zoom ends.',
    sources: ['quarkLimit'],
    motion: RACES,
  },
  electron: {
    from: -12,
    truth: 'illustration',
    note: 'An electron. No experiment has found a size, or anything inside. If it has a size, it is smaller than the ball around it. Nobody has looked any closer, so this is where the zoom ends.',
    sources: ['electronLimit', 'vacuum'],
    motion: SPROUTS,
  },
};

export const ELEMENTS: Record<string, string> = {
  H: 'hydrogen', C: 'carbon', N: 'nitrogen', O: 'oxygen', Na: 'sodium', Mg: 'magnesium', Al: 'aluminium', Si: 'silicon', P: 'phosphorus',
  S: 'sulphur', Cl: 'chlorine', K: 'potassium', Ca: 'calcium', Mn: 'manganese', Fe: 'iron',
};

/**
 * How large atoms are drawn, in nanometres, and in which colour. Ionic radii are from Shannon 1976, covalent
 * ones from Cordero 2008, and for iron it is half the distance between neighbours.
 */
const LOOKS: Record<string, AtomLook> = {
  Na: { element: 'Na', radius: 0.102, color: 0xa877e8 },
  Cl: { element: 'Cl', radius: 0.181, color: 0x4fc06a },
  Si: { element: 'Si', radius: 0.111, color: 0xe3bf96 },
  O: { element: 'O', radius: 0.066, color: 0xe2574c },
  Fe: { element: 'Fe', radius: 0.1241, color: 0xd9813f },
  H: { element: 'H', radius: 0.031, color: 0xf2f2f2 },
  Al: { element: 'Al', radius: 0.121, color: 0xb7a9b4 },
  K: { element: 'K', radius: 0.151, color: 0x9a6be0 },
  Ca: { element: 'Ca', radius: 0.1, color: 0x6fcf4a },
  C: { element: 'C', radius: 0.076, color: 0x7d838c },
  N: { element: 'N', radius: 0.071, color: 0x5577dd },
  S: { element: 'S', radius: 0.105, color: 0xe8cb3a },
  P: { element: 'P', radius: 0.107, color: 0xe58a34 },
  Mg: { element: 'Mg', radius: 0.141, color: 0xb7f06c },
  Mn: { element: 'Mn', radius: 0.139, color: 0xa56fd0 },
};
/** Carbon is in every part of a living thing, so there its colour says which part that is. */
const CARBON: Record<string, number> = {
  chlorophyll: 0x4fa348, carotene: 0xe39b3a, fat: 0xb5ac92, 'carrier of electrons': 0xc67f5c, protein: 0x8b919b, pigment: 0xb14fc0, keratin: 0x9a7f68,
  haem: 0xb0503c, DNA: 0x6f63b8, 'DNA between': 0xa58fd8, cellulose: 0xa88b5e, 'RNA of the ribosome': 0xa08a55, 'RNA with the plan': 0x3f9f9a, 'new protein': 0xd4617c, 'protein of the ribosome': 0x6b8cab,
  'half for glutamate': 0x6b8cab, 'half for glycine': 0xc98a5a, sugar: 0xb9b27a, myosin: 0xb0503c, actin: 0x8b919b, tropomyosin: 0x5fa39a, 'spent fuel': 0xe3a53a,
  'alpha tubulin': 0x5f9f8a, 'beta tubulin': 0x7f93c4, fuel: 0xe3a53a, 'protein inside the tube': 0xc67f8c, collagen: 0xb59a6a, glycol: 0xa89cb8,
  engine: 0xe3a53a, 'large part': 0x8b919b, 'part with the wire': 0x6b8cab, 'small part': 0x5fa39a,
};

/**
 * How far atoms are from their places at room temperature because of their warmth, along each axis, in nanometres. In
 * crystals this was measured together with the places. For glass it is about what it is in quartz.
 */
const crystal = (name: keyof typeof CRYSTALS, sway: Record<string, number>, square = false) => {
  const made = new Crystal(CRYSTALS[name] as CrystalData, Object.keys(sway).map((element) => LOOKS[element]!), square);
  made.motion = new Motion({ sway: Object.values(sway), soft: false, swings: VIBRATIONS[name] });
  return made;
};
/** The same in proteins and other large molecules, which are a lot softer. */
const SOFT = 0.06;
/** Something with so many atoms that they come in a file of their own. */
const molecule = (name: keyof typeof MOLECULES, sway?: Record<string, number>) => {
  const data = MOLECULES[name] as CrystalData;
  const looks = data.kinds!.map(([element, part]): AtomLook => ({ ...LOOKS[element!]!, ...(part && { part }), ...(element === 'C' && part && { color: CARBON[part]! }) }));
  const made = new Crystal(data, looks, false);
  made.motion = new Motion({ sway: looks.map(({ element }) => sway?.[element] ?? SOFT), soft: !sway, ...(name === 'glass' && { swings: VIBRATIONS.glass }) });
  return made;
};
const entry = (name: keyof typeof CRYSTALS, by: string): ThingFacts['measured'] => {
  const { entry: number } = CRYSTALS[name] as CrystalData;
  return { source: 'crystallography', name: `${by}, entry ${number}`, page: `${number}.html` };
};
const protein = (number: string, by: string): ThingFacts['measured'] => ({ source: 'proteinBank', name: `${by}, entry ${number}`, page: `structure/${number}` });
const pictures = (name: keyof typeof PICTURES) => PICTURES[name] as { depth: number; pictures: ThingFacts['pictures'] };

const SMOOTH = 'Smaller than a wave of light, so nothing here has a colour. How it broke is drawn in: broken surfaces look much the same at every size. Keep zooming in.';
const BALLS = 'The balls and their colours are a convention. Necks join atoms that share electrons.';
const OTHER_CRYSTAL = 'Its place was measured with X-rays, in another crystal of the same kind.';
const MADE_UP = 'The homestead and everything in it are made up. Keep zooming in: what is inside was measured, all the way to the atoms.';

const ORGANS_ARE_REAL = 'The homestead and the bench are made up. The organs on it are not: each was scanned as a whole. Keep zooming in, all the way to the atoms.';
const BY_COMPUTER = 'It was cut only on the computer, and the colours are added.';

/** Why nothing moves in some views, to follow after their note. */
const WINDLESS = 'There is no wind here, so nothing moves from this far away.';
const IN_LIFE = 'Nothing moves from this far away. Closer by it does what it did while it was alive.';
const ROT_LATER = 'Nothing moves from this far away. Closer by you see how the rot spreads.';
const SOLID = 'Nothing moves here, because it is solid. Only its atoms tremble, far too little to see from here.';
const TOO_SMALL = 'From here nothing seems to move. What does is too small to see.';
const DEAD_WOOD = 'Nothing moves here, because this wood is dead and dry. Only its atoms tremble, far too little to see from here.';
const DRY_TUBES = 'Nothing moves here, because this wood is dead and dry. While the tree lived, water rose through these tubes, straight towards you.';
const ON_A_SLIDE = 'Nothing moves here, because what lies on such a slide is no longer alive.';
const GREW_OUT = 'Nothing moves here, because it is no longer alive. While it was, the hair grew out of the skin along the way you look, and far too slowly to see.';
const PACKED = 'Nothing moves here. The cells of a hair die while it grows, and are packed too tightly for anything to get about.';
const UNSEEN_AIR = 'The cells keep still. Air and water vapour pass between them, and neither can be seen.';
const HELD_FAST = 'Nothing moves here, because each thread is held fast by those around it. Only its atoms tremble, far too little to see from here.';
const WALLS = 'The walls of these cells keep still. What moves is inside them, too small to see from here.';
const RUSHES_PAST = 'The silicon is solid and keeps still. Electrons that light has set free rush through it, but hardly one is ever in view here.';
const QUIET_KIDNEY = 'A kidney does not move by itself. Blood rushes through it while it is alive, but the cells in it are too small to see from here.';
const DEAD_CELLS = 'Nothing moves here, because these cells are dead.';
const ASLEEP = 'Nothing seems to move here. An apple lives on after it is picked, but its cells only use up their sugar, and that cannot be seen.';
const EMPTY = 'Nothing moves here, because the cell is dry and empty.';

/** Where the apple lies on the compost, in metres from the middle of the box, and how high its lowest point is. */
export const ON_COMPOST = { x: -0.27, y: 0.19, floor: 0.684 };
/** The four trays on the bench, in metres from its middle. */
export const TRAYS = [-0.93, -0.31, 0.31, 0.93].map((x) => ({ x, y: 0.04 }));
/** The cloth in them, above the ground. */
const TRAY_FLOOR = 0.8065;
/** What was scanned as a whole: in the middle over a place, and resting on its lowest point. */
const whole = (name: keyof typeof ORGANS, { x, y }: { x: number; y: number }, floor: number) => {
  const scan = ORGANS[name] as unknown as ScannedData;
  const { depth, pictures: walls } = pictures(name);
  const { low, high } = scan;
  const spot = new Vector3(x - (low[0] + high[0]) / 2000, y - (low[1] + high[1]) / 2000, floor - low[2] / 1000 - depth * 1e-6);
  return { outward: 'up', scan, spot, depth, pictures: walls, crystal: molecule(name), wet: true, beyondLight: true } satisfies Partial<ThingFacts>;
};
/** An organ in one of the trays. */
const organ = (name: keyof typeof ORGANS, tray: number) => {
  const { x, y } = TRAYS[tray]!;
  const all = whole(name, TRAYS[tray]!, TRAY_FLOOR);
  return {
    ...all,
    stand: 'bench', laid: all.pictures.map((_, i) => ({ relief: i === 0 ? 0 : i === 1 ? 0.35 : 0.6 })), height: 1.12,
    box: { half: new Vector3(1.25, 0.35, 0.41), middle: new Vector3(0, 0, 0.41) },
    grab: { half: new Vector3(0.16, 0.17, 0.05), middle: new Vector3(x, y, 0.84) },
  } satisfies Partial<ThingFacts>;
};

/** The way into a perfect crystal. */
const intoCrystal = (outside: string): Step[] => [
  { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
  { from: -1.3, truth: 'partly', note: outside, sources: ['crystallography'], still: SOLID },
  { from: -6.3, truth: 'partly', note: SMOOTH, sources: ['crystallography'], still: SOLID },
  { from: -7.3, truth: 'stand-in', note: `Every atom is where X-rays found it, in another crystal of the same kind. ${BALLS}`, sources: ['crystallography'], motion: TREMBLES },
];

export const THINGS: readonly ThingFacts[] = [
  {
    name: 'salt',
    label: 'Salt',
    title: 'a grain of salt',
    stand: 'table',
    places: ['On the table', 'A grain of salt', 'Inside the salt'],
    steps: intoCrystal('The shape of this grain and of the opening in it are made up. Salt splits along flat steps, because its atoms lie in straight rows, the way they were measured.'),
    crystal: crystal('salt', { Na: 0.0148, Cl: 0.0134 }, true),
    spot: new Vector3(0.18, -0.12, 0.76025),
    cut: 'steps',
    outward: 'up',
    depth: 50,
    pictures: [],
    box: { half: new Vector3(0.6, 0.4, 0.42), middle: new Vector3(0, 0, 0.42) },
    // The right side of the table in front. The left one belongs to the hair, and what is behind to the blood.
    grab: { half: new Vector3(0.325, 0.22, 0.42), middle: new Vector3(0.275, -0.18, 0.42) },
    height: 1.0,
    about: 'A salt shaker on a garden table, with some salt spilled beside it. The table, the shaker and the shape of the grain are made up.',
    facts: [['Atoms in this grain', 'about 1,200,000,000,000,000,000']],
    pair: ['Sodium to chlorine'],
    known: OTHER_CRYSTAL,
    truth: 'stand-in',
    measured: entry('salt', 'Walker et al. 2004'),
    roles: { Na: 'It has given one electron away to a chlorine atom.', Cl: 'It has taken one electron from a sodium atom.' },
    also: ['sodium chloride', 'salt shaker', 'table'],
  },
  {
    name: 'sand',
    label: 'Sand',
    title: 'a grain of sand',
    stand: 'sandpit',
    places: ['In the sandpit', 'A grain of sand', 'Inside the sand'],
    steps: intoCrystal('The shape of this grain and of the opening in it are made up. Quartz breaks in shells, like glass. Its atoms lie the way they were measured.'),
    crystal: crystal('sand', { Si: 0.008, O: 0.0115 }),
    spot: new Vector3(0, 0, 0.1603),
    cut: 'shells',
    outward: 'up',
    depth: 60,
    pictures: [],
    box: null,
    height: 0.45,
    about: 'A sandpit. The shapes of its grains are made up. Most sand is quartz: silicon and oxygen.',
    facts: [['Atoms in this grain', 'about 10,000,000,000,000,000,000']],
    pair: ['Silicon to oxygen'],
    known: OTHER_CRYSTAL,
    truth: 'stand-in',
    measured: entry('sand', 'Levien et al. 1980'),
    roles: { Si: 'It holds on to four oxygen atoms.', O: 'It links two silicon atoms.' },
    also: ['quartz', 'sandpit', 'silicon', 'oxygen'],
  },
  {
    name: 'iron',
    label: 'Iron',
    title: 'the iron of the gate',
    stand: 'gate',
    places: ['At the gate', 'Crystals of iron', 'Inside the iron'],
    steps: intoCrystal('The shapes of these crystals and of the opening are made up. Iron stretches before it tears, and that leaves small bowls behind. Its atoms lie the way they were measured.'),
    crystal: crystal('iron', { Fe: 0.0067 }, true),
    spot: new Vector3(0, -0.02, 1.08),
    cut: 'bowls',
    outward: 'front',
    depth: 12,
    skin: 'metal',
    pictures: [],
    box: { half: new Vector3(0.68, 0.06, 0.85), middle: new Vector3(0, 0, 0.85) },
    height: 1.95,
    about: 'An iron gate, with a scratch in its paint. Iron is made of many small crystals side by side. The gate and the shapes of those crystals are made up.',
    facts: [['Crystals in the metal', 'about 0.07 mm wide here']],
    pair: ['Iron to iron'],
    known: OTHER_CRYSTAL,
    truth: 'stand-in',
    measured: entry('iron', 'Wilburn and Bassett 1978'),
    roles: { Fe: 'It has eight nearest neighbours, all of them iron.' },
    also: ['iron gate', 'metal'],
  },
  {
    name: 'rock',
    label: 'Rock',
    title: 'the granite boulder',
    stand: 'path',
    places: ['On the boulder', 'A crystal of feldspar', 'Inside the feldspar'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'Granite: pink and white feldspar, grey quartz and black mica. Their usual sizes and shares are known, but these grains are drawn in.', sources: [], still: SOLID },
      { from: -3.2, truth: 'partly', note: 'An opening in a crystal of pink feldspar, which splits along flat steps. The opening is made up. The atoms in it lie the way they were measured.', sources: ['crystallography'], still: SOLID },
      { from: -6.3, truth: 'partly', note: SMOOTH, sources: ['crystallography'], still: SOLID },
      { from: -7.3, truth: 'stand-in', note: `Every atom is where X-rays found it, in another crystal of the same kind. Aluminium and silicon take turns in some places, and here the more common one is drawn. ${BALLS}`, sources: ['crystallography'], motion: TREMBLES },
    ],
    crystal: crystal('rock', { K: 0.0148, Al: 0.0084, Si: 0.0084, O: 0.0126 }),
    spot: new Vector3(0.68, 0.05, 0.5),
    cut: 'steps',
    outward: 'up',
    depth: 60,
    skin: 'granite',
    pictures: [],
    box: { half: new Vector3(0.44, 0.38, 0.26), middle: new Vector3(0.68, 0.05, 0.25) },
    height: 0.85,
    about: 'A boulder of granite, a rock that cooled slowly deep underground, so its crystals had time to grow. The boulder and the places of the crystals are made up. Zooming in leads into pink feldspar, the most common of them.',
    facts: [['Made of', 'feldspar, quartz and mica'], ['Crystals in the rock', 'about 2.6 mm wide here']],
    pair: ['Silicon to oxygen'],
    known: OTHER_CRYSTAL,
    truth: 'stand-in',
    measured: entry('rock', 'Bailey 1969'),
    roles: {
      K: 'It fills a hollow in a frame of silicon, aluminium and oxygen, and holds it together with its charge.',
      Al: 'It sits where a silicon atom could have been, and holds on to four oxygen atoms.',
      Si: 'It holds on to four oxygen atoms.',
      O: 'It links two atoms of silicon or aluminium.',
    },
    also: ['granite', 'boulder', 'stone', 'feldspar', 'potassium', 'aluminium', 'mineral'],
  },
  {
    name: 'glass',
    label: 'Glass',
    title: 'the glass of the cold frame',
    stand: 'frame',
    places: ['On the cold frame', 'A chip in the glass', 'Inside the glass'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'A lid of glass on a box of seedlings, with a small chip in it. All of it is made up.', sources: [], still: SOLID },
      { from: -3.2, truth: 'illustration', note: 'An opening in the glass. Glass has no flat planes to split along, so it breaks in shells with fine ripples. They are drawn in.', sources: [], still: SOLID },
      { from: -6.3, truth: 'illustration', note: SMOOTH, sources: [], still: SOLID },
      { from: -7.3, truth: 'simulated', note: `Glass has no pattern that repeats, so nobody can measure where each atom is. A computer melted a tiny block of quartz and cooled it down again, and this is what came out. ${BALLS}`, sources: ['silicaForces'], motion: GLASS_TREMBLES },
    ],
    crystal: molecule('glass', { Si: 0.009, O: 0.0125 }),
    swings: 'glass-motion.bin',
    spot: new Vector3(0.12, -0.1, 0.35),
    cut: 'shells',
    outward: 'up',
    depth: 40,
    skin: 'frost',
    pictures: [],
    box: { half: new Vector3(0.6, 0.4, 0.18), middle: new Vector3(0, 0, 0.18) },
    height: 0.65,
    about: 'A cold frame, a low box with a lid of glass to grow seedlings in. It is made up. Its glass is pure silica here. Window glass also has sodium and calcium in it, which make it melt more easily.',
    facts: [['Atoms in the simulation', '648, in a block that repeats'], ['Density', '2.20 g/cm³, as measured']],
    pair: ['Silicon to oxygen', 0.162],
    known: 'Its place comes from a simulation of melted quartz that cools down, with forces that are known to give the right distances.',
    truth: 'simulated',
    measured: { source: 'silicaForces' },
    roles: { Si: 'It holds on to four oxygen atoms, as in a crystal, but no two of these groups are turned alike.', O: 'It links two silicon atoms.' },
    also: ['window', 'pane', 'cold frame', 'greenhouse', 'silica', 'silicon'],
  },
  {
    name: 'concrete',
    label: 'Concrete',
    title: 'the concrete of the path',
    stand: 'path',
    places: ['On the path', 'Inside the cement', 'Inside calcium hydroxide'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'Pebbles and sand, held together by cement. All of them are drawn in, in the usual sizes.', sources: [], still: SOLID },
      { from: -3.8, truth: 'stand-in', note: 'A real X-ray scan of another piece of hardened cement. White has not met water yet, light grey is calcium hydroxide, darker grey is the glue of cement, and black is air.', sources: ['cementScan'], still: SOLID },
      { from: -5.6, place: 'A crystal of calcium hydroxide', truth: 'partly', note: 'This light grey crystal is where the scan has one. The scan is too coarse from here on, so how it splits is drawn in: into flat layers, as such crystals do.', sources: ['cementScan', 'crystallography'], still: SOLID },
      { from: -7.3, truth: 'stand-in', note: `Every atom is where it was measured, in another crystal of calcium hydroxide. The glue around it has no such order. ${BALLS}`, sources: ['crystallography'], motion: TREMBLES },
    ],
    crystal: crystal('concrete', { Ca: 0.0095, O: 0.0105, H: 0.021 }),
    spot: new Vector3(-0.11, 0, 0.05),
    cut: 'steps',
    outward: 'up',
    skin: 'concrete',
    ...pictures('concrete'),
    box: null,
    grab: { half: new Vector3(0.62, 0.3, 0.12), middle: new Vector3(-0.42, 0, 0.12) },
    height: 0.35,
    about: 'Slabs of concrete: pebbles and sand, held together by cement. The slabs and the pebbles are made up. The cement between them is a real scan of another piece, 0.04 mm wide, and zooming in leads into one of its crystals.',
    facts: [['Made of', 'pebbles, sand and cement'], ['Smallest thing in the scan', 'about 0.04 thousandths of a millimetre']],
    pair: ['Oxygen to hydrogen'],
    known: 'Its place was measured with neutrons, in another crystal of the same kind.',
    truth: 'stand-in',
    measured: entry('concrete', 'Desgranges et al. 1993'),
    roles: { Ca: 'It has given away two electrons, and lies between two layers of oxygen.', O: 'It holds on to one hydrogen atom, and lies next to three of calcium.', H: 'It is bound to one oxygen atom, and points away from the layer of calcium.' },
    also: ['cement', 'path', 'slab', 'paving', 'calcium', 'calcium hydroxide', 'portlandite'],
  },
  {
    name: 'leaf',
    label: 'Leaf',
    title: 'the leaf of the maple',
    stand: 'tree',
    places: ['On the leaf', 'Inside the leaf', 'Between the atoms of a leaf'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'The top of a maple leaf. Its veins, the cells of its skin and the pores between them are drawn in.', sources: [], still: TOO_SMALL },
      { from: -2.6, place: 'On the skin of a leaf', truth: 'illustration', note: 'Cells that fit like pieces of a puzzle, and between them the pores through which a leaf breathes. All of it is drawn in. Most trees have their pores only on the underside of a leaf. Here they are on top, so that you can see them.', sources: [], motion: OPENS },
      { from: -3.3, truth: 'stand-in', note: 'A real X-ray scan of another maple leaf. Green are its cells, dark is the air between them, and pale are the veins. The colours are added.', sources: ['leafScans'], still: UNSEEN_AIR },
      { from: -4.35, place: 'Among the cells of a leaf', truth: 'stand-in', note: `A real scan with an electron microscope, of a relative of tobacco. The dark green bodies are chloroplasts, where a leaf turns light into sugar. The colours are added.`, sources: ['cellScan'], motion: STREAMS },
      { from: -5.5, place: 'Inside a chloroplast', truth: 'stand-in', note: 'A real scan of a chloroplast of tobacco. The dark stacks are membranes full of chlorophyll, and the large smooth body is starch. The colours are added.', sources: ['chloroplastScan'], motion: STORES },
      { from: -6.0, place: 'In a stack of membranes', truth: 'simulated', note: 'A stack of thin membranes, seen from the side. Each large green body is one photosystem II in its measured shape, a machine that splits water with light. A computer set them in rows, about as crowded as they are in a leaf. The smaller bodies are made up, and the colours are added.', sources: ['chloroplastScan', 'proteinBank'], motion: STUCK },
      { from: -7.3, place: 'Photosystem II', truth: 'stand-in', note: `The machine that splits water with light, here from a pea. Every atom is where an electron microscope found it. Only the first few layers at the opening are drawn. ${BALLS}`, sources: ['proteinBank', 'packing'], motion: HOPS },
    ],
    light: 'hops',
    crystal: molecule('leaf'),
    spot: new Vector3(0.009, 0, 1.05),
    outward: 'up',
    skin: 'leaf',
    ...pictures('leaf'),
    wet: true,
    filling: { size: 0.0089, rows: (14 * Math.PI) / 180, within: 0.6, behind: 0.22, colors: [0x5d8a3c, 0x7f8f45, 0x0d2409] },
    stirs: [null, { far: 0.16, wide: 6, pace: 0.5, dark: true }, null],
    acts: [null, null, 'feeds'],
    beyondLight: true,
    box: { half: new Vector3(0.3, 0.32, 1.2), middle: new Vector3(0, 0.22, 1.2) },
    height: 2.55,
    about: 'A young maple with one leaf held out in front. The tree is made up. Inside the leaf are real scans, each of another plant: first maple, then tobacco and its relative, and at the end a protein of a pea.',
    facts: [['Chloroplasts in the scan', 'about 0.006 mm long'], ['Atoms in photosystem II', '98,986, without hydrogen']],
    pair: ['Magnesium to nitrogen', 0.201],
    known: 'Its place was measured with an electron microscope, in photosystem II of a pea.',
    truth: 'stand-in',
    measured: protein('5XNL', 'Su et al. 2017'),
    roles: {
      'Mg chlorophyll': 'It sits in the middle of a chlorophyll, held by four nitrogen atoms. Chlorophyll catches the light, and makes leaves green.',
      chlorophyll: 'It is part of a chlorophyll, which catches the light, and makes leaves green.',
      carotene: 'It is part of a carotenoid, which helps to catch light, and protects the leaf from too much of it.',
      fat: 'It is part of a fat of the membrane that holds everything in place.',
      water: 'It belongs to a molecule of water. Its two hydrogen atoms were not seen.',
      'group that splits water': 'It is part of a group of four manganese atoms, one of calcium and five of oxygen that takes water apart. Groups like this one made the oxygen in the air.',
      'carrier of electrons': 'It is part of a molecule that takes electrons and passes them on.',
      'Fe protein': 'It lies between the places where electrons are passed on.',
      'Cl protein': 'It lies close to the group that splits water.',
      protein: 'It is part of the protein that holds the chlorophyll in place.',
    },
    also: ['tree', 'maple', 'chloroplast', 'chlorophyll', 'photosystem', 'plant cell', 'magnesium'],
  },
  {
    name: 'grass',
    label: 'Grass',
    title: 'the blade of grass',
    stand: 'bed',
    places: ['On a blade of grass', 'Inside the grass', 'Inside cellulose'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'A blade of grass that bends over. Its cells lie in rows, and are drawn in.', sources: [], still: TOO_SMALL },
      { from: -2.6, place: 'On the skin of a blade of grass', truth: 'illustration', note: 'Long cells in rows, and between them the pores through which grass breathes. All of it is drawn in.', sources: [], motion: OPENS },
      { from: -3.4, truth: 'stand-in', note: 'A real X-ray scan of reed grass. The pale outside is its skin, green are the cells inside, and dark is the air between them. The colours are added.', sources: ['leafScans'], still: UNSEEN_AIR },
      { from: -4.6, place: 'Among the cells', truth: 'stand-in', note: 'A real scan with an electron microscope, of a relative of tobacco, because none of grass was found. The way in leads to the wall between a cell and the air. The colours are added.', sources: ['cellScan'], motion: DRIFTS },
      { from: -5.6, place: 'The wall of a cell', truth: 'stand-in', note: 'A real scan of the wall of a cell of tobacco. Such walls keep a blade of grass upright. They are woven out of threads of cellulose, too thin to see here.', sources: ['chloroplastScan'], motion: WEAVES },
      { from: -6.7, place: 'Inside the wall of a cell', truth: 'partly', note: 'Threads of cellulose are only about 3 nm thick, and lie side by side in bundles. How they lie is drawn in. Further in it is one large crystal.', sources: ['chloroplastScan', 'crystallography'], still: HELD_FAST },
      { from: -7.3, truth: 'stand-in', note: `Long chains of sugar, side by side. Every atom is where it was measured, in a purer and larger crystal of cellulose. ${BALLS}`, sources: ['crystallography'], motion: TREMBLES },
    ],
    crystal: crystal('grass', { C: 0.014, O: 0.016, H: 0.02 }),
    spot: new Vector3(-0.32, -0.12, 0.2),
    cut: 'fibres',
    outward: 'up',
    skin: 'grass',
    ...pictures('grass'),
    stirs: [null, { far: 0.16, wide: 6, pace: 0.5, dark: true }, null],
    beyondLight: true,
    box: null,
    grab: { half: new Vector3(0.325, 0.4, 0.17), middle: new Vector3(-0.325, 0, 0.17) },
    height: 0.62,
    about: 'Tall grass in a flower bed, with one blade that bends over. The bed and the blade are made up. Inside are real scans: first of reed grass, and further in of tobacco and its relative.',
    facts: [['Threads of cellulose', 'about 3 nm thick in a real plant']],
    pair: ['Carbon to carbon', 0.153],
    known: 'Its place was measured with X-rays and neutrons, in a large crystal of cellulose.',
    truth: 'stand-in',
    measured: entry('grass', 'Nishiyama et al. 2002'),
    roles: { C: 'It is part of a ring of sugar. Many such rings in a row make a chain of cellulose.', O: 'It is part of a sugar, or links one sugar to the next.', H: 'It is bound to a carbon atom of a sugar. Those that belong on oxygen, and hold on to the next chain, were not listed.' },
    also: ['blade of grass', 'lawn', 'reed', 'cellulose', 'cell wall', 'sugar', 'carbon', 'flower bed'],
  },
  {
    name: 'petal',
    label: 'Flower petal',
    title: 'the petal of the flower',
    stand: 'bed',
    places: ['On the flower', 'Among the cells of a petal', 'In the sap of a petal'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'A flower with five petals. All of it is drawn in.', sources: [], still: TOO_SMALL },
      { from: -3.6, truth: 'stand-in', note: 'A real scan with a light microscope, of a petal of Gilia stellata. Each cell stands up like a cone. One of them is cut open. The violet is added.', sources: ['petalScan'], still: WALLS },
      { from: -5.1, place: 'Inside a cell of a petal', truth: 'partly', note: 'Most of a cell is a bubble of clear sap, with the pigment in it. In many petals some of it gathers in tiny droplets. The scan shows no more from here on, so they are drawn in, smaller than most.', sources: ['petalScan'], motion: PUSHES_DROPLETS },
      { from: -7.3, truth: 'simulated', note: `Atoms in a liquid never stay in place. A computer let one molecule of a red pigment float in water. In a petal the pigment also carries sugars. ${BALLS}`, sources: ['waterForces', 'proteinBank'], motion: PUSHES },
    ],
    crystal: molecule('petal'),
    film: 'petal-motion.bin',
    spot: new Vector3(0.3, -0.08, 0.3),
    outward: 'up',
    skin: 'petal',
    ...pictures('petal'),
    laid: [{ relief: 0.7 }],
    wet: true,
    box: null,
    grab: { half: new Vector3(0.325, 0.4, 0.17), middle: new Vector3(0.325, 0, 0.17) },
    height: 0.62,
    about: 'Violet flowers in a flower bed. They are made up. The cells of the petal are a real scan of another flower, and zooming in leads into the sap of one of them. The pigment is cyanidin, which colours many red and purple flowers.',
    facts: [['Atoms in the simulation', '2,201, in a block that repeats']],
    pair: ['Carbon to oxygen in the ring', 0.13],
    known: 'Its place comes from a simulation of a drop of water with one molecule of pigment, whose shape was measured with X-rays.',
    truth: 'simulated',
    measured: { source: 'waterForces' },
    roles: {
      'O pigment': 'It is part of cyanidin, a pigment that colours many red and purple flowers.',
      pigment: 'It is part of cyanidin, a pigment that colours many red and purple flowers.',
      'O water': 'It belongs to a molecule of water, and holds on to two hydrogen atoms.',
      'H water': 'It belongs to a molecule of water, and is bound to its oxygen atom.',
    },
    also: ['flower', 'petal', 'gilia', 'pigment', 'cyanidin', 'anthocyanin', 'water', 'hydrogen', 'flower bed'],
  },
  {
    name: 'hair',
    label: 'Hair',
    title: 'the hair on the glass slide',
    stand: 'table',
    places: ['On the glass slide', 'Around the root of a hair', 'Inside keratin'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'partly', note: 'A thin slice of the skin of a mouse on a slide of glass, as they are made for microscopes. The small rings are roots of hairs, cut across. One of them was scanned, and the others are copies of it. The rest is drawn.', sources: ['hairScan'], still: ON_A_SLIDE },
      { from: -3.5, truth: 'stand-in', note: 'A real scan with an electron microscope, of a hair of a mouse in its root. The golden middle is the hair, 0.015 mm thick. A dark sheath holds on to it, and around that is living skin. The colours are added.', sources: ['hairScan'], still: GREW_OUT },
      { from: -4.6, place: 'Inside a hair', truth: 'stand-in', note: 'The same scan. A hair is made of long cells that have died. They are packed with keratin, and hardly anything else can be told apart in them. The colours are added.', sources: ['hairScan'], still: PACKED },
      { from: -6.1, place: 'Among threads of keratin', truth: 'illustration', note: 'Threads of keratin, about 7 nm thick, cut across. They are too thin for the scan, so they are drawn, in the usual sizes.', sources: [], still: PACKED },
      { from: -7.3, truth: 'stand-in', note: `Keratin of skin, a close relative of that of hair. Every atom is where X-rays found it in a crystal, where the molecules are packed in another way than in a hair. ${BALLS}`, sources: ['proteinBank', 'packing'], motion: BENDS },
    ],
    crystal: molecule('hair'),
    spot: new Vector3(-0.27, -0.16, 0.76101),
    outward: 'up',
    ...pictures('hair'),
    vivid: true,
    beyondLight: true,
    box: null,
    grab: { half: new Vector3(0.275, 0.22, 0.4), middle: new Vector3(-0.325, -0.18, 0.4) },
    height: 0.95,
    about: 'A slice of the skin of a mouse on a glass slide, on the garden table. The glass and most of the slice are made up. In the middle is a real scan of a hair in its root. The threads inside the hair are drawn, in sizes that were measured by others, and its atoms are real again.',
    facts: [['Thickness', '0.015 mm, about a fifth of one of ours'], ['Threads of keratin', 'about 7 nm thick']],
    pair: ['Sulphur to sulphur', 0.204],
    known: 'Its place was measured with X-rays, in keratin of skin. Hair has kinds of its own.',
    truth: 'stand-in',
    measured: protein('3TNU', 'Lee et al. 2012'),
    roles: {
      'S keratin': 'It is part of keratin. Hair has many pairs of sulphur atoms that tie one molecule to the next, and they make it strong.',
      keratin: 'It is part of keratin, the protein that hair, nails and skin are made of.',
      water: 'It belongs to a molecule of water in the crystal. Its two hydrogen atoms were not seen.',
    },
    also: ['mouse', 'skin', 'hair root', 'follicle', 'glass slide', 'keratin', 'protein', 'sulphur'],
  },
  {
    name: 'blood',
    label: 'Red blood cell',
    title: 'the red cells in the drop of blood',
    stand: 'table',
    places: ['On the plaster', 'Among red blood cells', 'Inside haemoglobin'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'A plaster with a fresh drop of blood on it. All of it is drawn in, in the usual sizes.', sources: [], still: TOO_SMALL },
      { from: -3.4, truth: 'partly', note: 'Each red cell has the shape and size that were measured in human blood. Some stick together in stacks, as they like to do. The small pale ones are platelets, which close wounds. How they lie is made up, and so that you can see through, there are fewer than in truth. The colours are added.', sources: ['redCells'], motion: JOSTLES },
      { from: -4.6, place: 'Inside a red blood cell', truth: 'stand-in', note: 'A real scan with an electron microscope, of a red cell of a mouse. It has no nucleus. Nearly all that is in it is haemoglobin, so it looks the same everywhere. The colours are added.', sources: ['bloodScan'], motion: FLICKERS },
      { from: -5.9, place: 'In a crowd of haemoglobin', truth: 'simulated', note: 'Each red body is one molecule of human haemoglobin, in its measured shape. A computer packed them together, as many as there are in a red cell. The colours are added.', sources: ['proteinBank'], motion: CROWDS },
      { from: -7.3, truth: 'simulated', note: `Within a molecule every atom is where X-rays found it, in haemoglobin of a human. How the molecules lie beside each other comes from a computer. Hydrogen and the water in between are left out. ${BALLS}`, sources: ['proteinBank', 'packing'], motion: BENDS },
    ],
    crystal: molecule('blood'),
    spot: new Vector3(-0.0019, 0.24, 0.7634),
    outward: 'up',
    close: 0.34,
    skin: 'blood',
    ...pictures('blood'),
    stirs: [{ far: 0.3, wide: 10, pace: 0.7 }, { far: 0.06, wide: 2.6, pace: 1.4 }],
    laid: [{ relief: 0.4, deep: true }, null],
    wet: true,
    filling: { size: 0.0064, within: 2.6, behind: 0.115, colors: [0xd23a26, 0xa81f1c, 0x2c0504] },
    beyondLight: true,
    box: null,
    grab: { half: new Vector3(0.6, 0.18, 0.39), middle: new Vector3(0, 0.22, 0.39) },
    height: 0.95,
    about: 'A drop of blood on a plaster, on the garden table. The plaster and the drop are made up. The red cells in it have the shape that was measured in human blood. Inside one of them is a real scan of a cell of a mouse, and in that human haemoglobin, the protein that carries oxygen and makes blood red.',
    facts: [['Red cells in a cubic millimetre', 'about 5 million'], ['Haemoglobin in one red cell', 'about 270 million molecules']],
    pair: ['Iron to nitrogen', 0.2],
    known: 'Its place in the molecule was measured with X-rays, in a crystal of human haemoglobin. Where the molecule lies comes from a computer.',
    truth: 'simulated',
    measured: protein('2DN1', 'Park et al. 2006'),
    roles: {
      'Fe haem': 'It sits in the middle of a haem, and can hold one molecule of oxygen from the air. This iron makes blood red.',
      haem: 'It is part of a haem, the flat ring that holds the iron. Each haemoglobin has four of them.',
      'oxygen it carries': 'It is part of a molecule of oxygen from the air, which holds on to the iron until the blood reaches a place that needs it.',
      protein: 'It is part of the protein that folds around the haem, and lets go of the oxygen where there is little of it.',
    },
    also: ['blood', 'drop of blood', 'plaster', 'red cell', 'red blood cells', 'haemoglobin', 'hemoglobin', 'iron', 'oxygen', 'table'],
  },
  {
    name: 'white',
    label: 'White blood cell',
    title: 'the white cell in the drop of blood',
    stand: 'table',
    places: ['On the plaster', 'A white cell among red ones', 'Inside DNA'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'A plaster with a fresh drop of blood on it. All of it is drawn in, in the usual sizes.', sources: [], still: TOO_SMALL },
      { from: -3.4, truth: 'partly', note: 'The pale cell with all the folds is a white one, drawn in the usual size. The red ones have the shape that was measured in human blood. There are about 700 of them for each white one. How they lie is made up, and the colours are added.', sources: ['redCells'], motion: CRAWLS },
      { from: -4.4, place: 'A white blood cell', truth: 'stand-in', note: 'A real scan with an electron microscope, of a human T cell that was grown in a laboratory. T cells find other cells that are ill. The large round body is its nucleus. The colours are added.', sources: ['tCellScan'], motion: LIVES },
      { from: -5.2, place: 'Inside its nucleus', truth: 'stand-in', note: 'The same scan. Where it is dark, DNA is packed away tightly. Where it is pale, it lies open, and can be read. The colours are added.', sources: ['tCellScan'], motion: SQUIRMS },
      { from: -6.0, place: 'In a tangle of DNA', truth: 'simulated', note: 'Beads of protein, each with DNA wound around it almost twice, and more DNA from one to the next. The shapes were measured. A computer laid out the string, as crowded as it is in a nucleus. The colours are added.', sources: ['proteinBank'], motion: TUGS },
      { from: -7.3, truth: 'simulated', note: `Within each bead every atom is where X-rays found it. The way of the DNA from one to the next comes from a computer. Hydrogen and the water in between are left out. ${BALLS}`, sources: ['proteinBank', 'packing'], motion: BENDS },
    ],
    crystal: molecule('white'),
    spot: new Vector3(0.0019, 0.24, 0.7634),
    outward: 'up',
    beside: 'blood',
    close: 0.34,
    skin: 'blood',
    ...pictures('white'),
    stirs: [{ far: 0.3, wide: 10, pace: 0.7 }, { far: 0.07, wide: 2.6 }, { far: 0.03, wide: 0.4, pace: 1.4 }],
    laid: [{ relief: 0.4, deep: true }, null, null],
    wet: true,
    filling: { size: 0.0125, within: 0.62, behind: 0.17, colors: [0x9a7fae, 0xa98a78, 0x120d2a] },
    beyondLight: true,
    box: null,
    grab: { half: new Vector3(0.6, 0.18, 0.39), middle: new Vector3(0, 0.22, 0.39) },
    height: 1.05,
    about: 'The same drop of blood on the plaster, at one of its white cells. The plaster and the drop are made up. The cell is a real scan of a human T cell, and zooming in leads into its nucleus, to the DNA.',
    facts: [['DNA in one nucleus', 'about 2 metres, in 46 pieces'], ['Beads it is wound around', 'about 30 million, 0.000011 mm wide']],
    pair: ['Carbon to oxygen', 0.142],
    known: 'Its place in the bead was measured with X-rays, in a crystal of such beads. Where the bead lies comes from a computer.',
    truth: 'simulated',
    measured: protein('1KX5', 'Davey et al. 2002'),
    roles: {
      'P DNA': 'It links one sugar to the next in the backbone of DNA.',
      DNA: 'It is part of DNA, wound around a bead of protein. The order of its four kinds of letters is the plan of the whole body.',
      'P DNA between': 'It links one sugar to the next in the backbone of DNA.',
      'DNA between': 'It is part of the DNA that leads from one bead to the next.',
      protein: 'It is part of a histone. Eight of them make the bead that DNA is wound around.',
    },
    also: ['blood', 'drop of blood', 'plaster', 'white cell', 'white blood cells', 'T cell', 'lymphocyte', 'nucleus', 'DNA', 'gene', 'chromosome', 'nucleosome', 'histone', 'carbon', 'phosphorus', 'table'],
  },
  {
    name: 'barrel',
    label: 'Rain barrel',
    title: 'the drop of rain on the leaf',
    stand: 'tub',
    places: ['In the rain barrel', 'Among algae in rain water', 'Inside water'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'A barrel full of rain, and a drop of it on a leaf that floats there. All of it is drawn in.', sources: [], still: TOO_SMALL },
      { from: -3.3, truth: 'partly', note: 'Life in old rain water. The green cells with two tails are algae, and the golden boats are diatoms, algae in a box of glass. The large one covered with hairs is a ciliate, which eats the others. The smallest are bacteria. They are drawn in the usual sizes, and closer together than in truth. Only the alga in the middle is a real scan.', sources: ['algaScan'], motion: SWIMS },
      { from: -4.3, place: 'Beside an alga', truth: 'stand-in', note: 'A real scan of an alga that was frozen in water in an instant. The folded layers on the left catch light, as in a leaf. The colours are added, and what floats around it is drawn in.', sources: ['algaScan'], motion: TREMBLES_IN_WATER },
      { from: -5.1, place: 'In the water', truth: 'illustration', note: 'Hardly anything but water is left here: tiny grains of clay, and viruses that prey on bacteria, with a head, a tail and six thin legs. They are drawn in the usual sizes, and far closer together than in truth.', sources: [], motion: PUSHED_ABOUT },
      { from: -7.3, truth: 'simulated', note: `Molecules of water, each with two atoms of hydrogen and one of oxygen. They never stay in place. A computer let them move, as they do at 15 °C. ${BALLS}`, sources: ['waterForces'], motion: TUMBLES },
    ],
    crystal: molecule('barrel'),
    film: 'barrel-motion.bin',
    spot: new Vector3(0.05, -0.1, 0.915),
    outward: 'up',
    skin: 'bead',
    ...pictures('barrel'),
    laid: [{ relief: 0, deep: true }, null],
    wet: true,
    ripples: 46,
    box: { half: new Vector3(0.36, 0.36, 0.47), middle: new Vector3(0, 0, 0.47) },
    height: 1.25,
    about: 'An oak barrel that is full of rain. It is made up, and so are the leaves that float on it. What swims in the drop on one of them is drawn after the real life in ponds, puddles and barrels like this one. In the middle is a real scan of an alga, Chlamydomonas. Zooming in leads into the water beside it.',
    facts: [['Molecules in this drop', 'about 2,300,000,000,000,000,000,000'], ['Atoms in the simulation', '1,761, in a block that repeats']],
    pair: ['Oxygen to hydrogen', 0.103],
    known: 'Its place comes from a simulation of water at 15 °C, with forces that are known to give the right distances.',
    truth: 'simulated',
    measured: { source: 'waterForces' },
    roles: { O: 'It holds two hydrogen atoms of its own, and pulls at those of the molecules around it.', H: 'It is bound to one oxygen atom, and leans towards that of another molecule. That holds water together.' },
    also: ['rain', 'drop', 'drop of rain', 'water', 'barrel', 'alga', 'algae', 'microbes', 'chlamydomonas', 'bacteria', 'hydrogen', 'oxygen'],
  },
  {
    name: 'fence',
    label: 'Wood',
    title: 'the wood of the fence',
    stand: 'posts',
    places: ['On the fence post', 'Among the cells of wood', 'Inside cellulose'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'The sawn top of a fence post of pine. Each ring is a year. The post and its rings are drawn in.', sources: [], still: DEAD_WOOD },
      { from: -2.9, truth: 'stand-in', note: 'A real X-ray scan of pine wood, cut across. Each hollow was a cell, a tube that carried water up the tree. Wide ones grew in spring, and narrow ones with thick walls in late summer. The colours are added.', sources: ['woodScan'], still: DRY_TUBES },
      { from: -4.2, place: 'The wall of a wood cell', truth: 'stand-in', note: 'One cell of a poplar, because no such picture of pine was found. A fine needle felt its way across it. The thick pale layer is nearly pure cellulose. The colours are added.', sources: ['wallMaps'], still: DEAD_WOOD },
      { from: -5.1, place: 'Inside the wall of a wood cell', truth: 'stand-in', note: 'The same wall of poplar from closer by, felt out with the same needle. The hollow of the cell is on the right. The colours are added.', sources: ['wallMaps'], still: DEAD_WOOD },
      { from: -6.4, place: 'Between threads of cellulose', truth: 'partly', note: 'The threads are too thin for this needle. They are drawn in, side by side in bundles, as they lie in such a wall. Keep zooming in.', sources: ['wallMaps', 'crystallography'], still: DEAD_WOOD },
      { from: -7.3, truth: 'simulated', note: `The ends of threads of cellulose, 18 molecules each. Within a thread every atom is where it was measured, in cellulose of a sea animal. How many molecules make up a thread of wood is still argued about, and how the threads stand is made up. What fills the gaps is left out. ${BALLS}`, sources: ['crystallography'], motion: TREMBLES },
    ],
    crystal: molecule('fence', { C: 0.016, O: 0.018, H: 0.022 }),
    spot: new Vector3(0.7, 0, 1.08),
    cut: 'fibres',
    outward: 'up',
    skin: 'wood',
    ...pictures('fence'),
    beyondLight: true,
    box: { half: new Vector3(0.75, 0.05, 0.54), middle: new Vector3(0, 0, 0.54) },
    height: 1.4,
    about: 'A fence of pine, grey from rain and sun. It is made up. In the top of one post are real pictures of wood: first cells of pine, then the wall of a cell of poplar. Zooming in leads to the cellulose that makes wood strong.',
    facts: [['Threads of cellulose', 'about 3 nm thick'], ['Share of cellulose in wood', 'about 40 to 50%']],
    pair: ['Carbon to carbon', 0.151],
    known: 'Its place in the thread was measured with X-rays and neutrons, in a purer piece of cellulose. How the threads stand is made up.',
    truth: 'simulated',
    measured: entry('grass', 'Nishiyama et al. 2002'),
    roles: { C: 'It is part of a ring of sugar. Many thousands of such rings in a row make one molecule of cellulose.', O: 'It is part of a sugar, or links one sugar to the next.', H: 'It is bound to a carbon atom of a sugar. Those that belong on oxygen were not listed.' },
    also: ['fence', 'wooden fence', 'post', 'timber', 'pine', 'poplar', 'tree ring', 'cell wall', 'cellulose', 'sugar', 'carbon'],
  },
  {
    name: 'heap',
    label: 'Compost',
    title: 'the crumb of soil in the compost',
    stand: 'bin',
    places: ['In the compost', 'Inside a crumb of soil', 'Inside a ribosome'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'A box of compost: crumbs of soil, dead leaves, twigs and peel. All of it is drawn in.', sources: [], still: TOO_SMALL },
      { from: -2.4, truth: 'stand-in', note: 'A real X-ray scan of a crumb of soil from a forest. The smooth bodies are grains of rock, and the dark gaps let air and water in. The one in the middle was left by a root. The colours are added.', sources: ['soilScan'], motion: SOAKS },
      { from: -3.8, place: 'On a piece of a plant', truth: 'stand-in', note: 'A real X-ray scan of a splinter of charred walnut shell, with bacteria on it. They are the brightest spots in the middle, only just large enough to be seen like this. The bacteria that swim around in front of it are drawn in, in the usual size. The colours are added.', sources: ['bacteriaScan'], motion: RUNS },
      { from: -5.3, place: 'Inside a bacterium', truth: 'stand-in', note: 'A real scan with an electron microscope, of Bacillus subtilis, which lives in soil and compost. The dark lines are its wall and its skin. The many dark dots inside are ribosomes. The colours are added.', sources: ['subtilisScan'], motion: JIGGLES },
      { from: -6.2, place: 'Between ribosomes', truth: 'simulated', note: 'Each large body is a ribosome in its measured shape, a machine that builds proteins. The small ones stand for all the other proteins, and are made up. A computer packed them together, as crowded as it is in a bacterium. The colours are added.', sources: ['proteinBank'], motion: JIGGLES },
      { from: -7.3, truth: 'simulated', note: `A ribosome of the same kind of bacterium, a machine that builds proteins. Within it, atoms are where an electron microscope found them. Where each ribosome lies is made up. Hydrogen and all that swims in between are left out. ${BALLS}`, sources: ['proteinBank', 'packing'], motion: BENDS },
    ],
    crystal: molecule('heap'),
    spot: new Vector3(0.06, -0.16, 0.706),
    outward: 'up',
    skin: 'soil',
    ...pictures('heap'),
    stirs: [null, null, { far: 0.009, wide: 0.1, pace: 1.3 }],
    acts: ['soaks', null, null],
    wet: true,
    filling: { size: 0.0105, within: 0.55, behind: 0.4, colors: [0x8d9a62, 0x9a8a5e, 0x23240f] },
    beyondLight: true,
    box: { half: new Vector3(0.52, 0.52, 0.44), middle: new Vector3(0, 0, 0.44) },
    grab: { half: new Vector3(0.255, 0.52, 0.44), middle: new Vector3(0.265, 0, 0.44) },
    height: 1.2,
    about: 'A wooden box of compost, where bacteria and fungi turn what is left of plants into soil. It is made up. In one of its crumbs are real scans: of soil, of bacteria on a piece of a plant, and of a bacterium from inside. Zooming in leads to a protein while it is being built.',
    facts: [['Bacteria in a gram of compost', 'up to about 1,000,000,000'], ['Ribosomes in one bacterium', 'thousands to tens of thousands']],
    pair: ['Nitrogen to carbon', 0.133],
    known: 'Its place in the ribosome was measured with an electron microscope. Where the ribosome lies is made up.',
    truth: 'simulated',
    measured: protein('3J9W', 'Sohmen et al. 2015'),
    roles: {
      'new protein': 'It is part of a protein that this ribosome was building. It leaves through a tunnel, as fast as it grows.',
      'RNA with the plan': 'It is part of the copy of a gene that says which piece comes next, or of a carrier that brings that piece.',
      'RNA of the ribosome': 'It is part of the RNA that makes up most of a ribosome, and links the pieces of a protein.',
      'protein of the ribosome': 'It is part of one of the many small proteins that hold a ribosome in shape.',
    },
    also: ['compost', 'compost heap', 'soil', 'earth', 'crumb', 'bacterium', 'bacteria', 'bacillus', 'ribosome', 'RNA', 'protein', 'nitrogen'],
  },
  {
    name: 'panel',
    label: 'Solar panel',
    title: 'the solar panel',
    stand: 'rack',
    places: ['On the solar panel', 'On a solar cell', 'Inside the silicon'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [], still: WINDLESS },
      { from: -0.6, truth: 'illustration', note: 'Cells of silicon behind glass. The thin lines are silver, and lead the current away. All of it is drawn, in the sizes of a common panel.', sources: [], still: TOO_SMALL },
      { from: -3.4, truth: 'illustration', note: 'The bare surface of a cell, without the glass and plastic above it. It is etched into tiny pyramids, so that less light gets away. They are drawn, with the angle that such pyramids have, because no picture was found that may be used.', sources: [], motion: SHINES },
      { from: -4.7, place: 'Inside the silicon of the cell', truth: 'partly', note: 'An opening in the cell, which is a slice of one single crystal, and splits along flat faces. The opening is made up. The atoms in it lie the way they were measured.', sources: ['crystallography'], motion: STRAYS },
      { from: -6.3, truth: 'partly', note: SMOOTH, sources: ['crystallography'], still: RUSHES_PAST },
      { from: -7.3, truth: 'stand-in', note: `Every atom is where X-rays found it, in another crystal of silicon. In a cell about one in a million is another element. ${BALLS}`, sources: ['crystallography'], motion: FREES },
    ],
    light: 'frees',
    crystal: crystal('panel', { Si: 0.0076 }, true),
    spot: new Vector3(0.083, 0, 0.81),
    cut: 'steps',
    outward: 'slanted',
    skin: 'cells',
    ...pictures('panel'),
    box: { half: new Vector3(0.58, 0.72, 0.67), middle: new Vector3(0, 0.02, 0.67) },
    height: 1.75,
    about: 'A solar panel on a stand. The panel and the surface of its cells are drawn. Light that reaches the silicon knocks electrons loose, and they flow away as electric current. Zooming in leads into the crystal.',
    facts: [['Size', '1.72 by 1.13 metres'], ['Thickness of a cell', 'about 0.16 mm'], ['Pyramids on it', 'a few thousandths of a millimetre wide']],
    pair: ['Silicon to silicon'],
    known: OTHER_CRYSTAL,
    truth: 'stand-in',
    measured: entry('panel', 'Hom et al. 1975'),
    roles: { Si: 'It holds on to four other silicon atoms, as carbon does in a diamond. Light can knock one of the electrons between them loose.' },
    also: ['solar cell', 'photovoltaic', 'silicon', 'electricity', 'sun', 'semiconductor'],
  },
  {
    name: 'brain',
    label: 'Brain',
    title: 'the brain',
    ...organ('brain', 0),
    life: 'throbs',
    acts: ['pulses', 'twinkles', 'fires', 'signals', null, null],
    places: ['On the cut through a brain', 'Inside the brain', 'In a receptor'],
    steps: [
      { from: Infinity, truth: 'illustration', note: ORGANS_ARE_REAL, sources: [], still: IN_LIFE },
      { from: -0.35, truth: 'real', note: `A real scan of a whole human brain, made with the X-rays of a synchrotron. The darker rim is grey matter, where the nerve cells are, and the paler inside is their wiring. ${BY_COMPUTER}`, sources: ['organAtlas'], motion: THROBS },
      { from: -1.7, truth: 'real', note: 'The same brain. This part of it was scanned once more, ten times as sharp. Two folds of the grey matter meet here, and the pale ring between them is a blood vessel. The colours are added.', sources: ['organAtlas'], motion: PULSES },
      { from: -2.45, place: 'In the grey matter', truth: 'real', note: 'Still the same brain. Every small dot in the grey matter is about as large as one cell. The thin skin along its edge holds it together. The colours are added.', sources: ['organAtlas'], motion: SENDS },
      { from: -3.25, place: 'Among nerve cells', truth: 'stand-in', note: 'A real scan with an electron microscope, of the brain of another person. The large pale bodies are nerve cells, each with its round nucleus. All that is between them is their wiring. The colours are added.', sources: ['cortexScan'], motion: SENDS },
      { from: -4.4, place: 'In the wiring of the brain', truth: 'stand-in', note: 'The same scan. Each closed outline is a branch of some nerve cell, cut across. Those with a thick dark wall are wrapped in fat, so that signals run faster along them. The colours are added.', sources: ['cortexScan'], motion: CARRIES },
      { from: -5.25, place: 'Where nerve cells meet', truth: 'stand-in', note: 'The same scan. The dark seam in the middle is a synapse: here one cell passes signals on to the next. The small bubbles are full of messengers. The three golden ones are drawn in, and the colours are added.', sources: ['cortexScan'], motion: RELEASES },
      { from: -5.85, place: 'At a synapse', truth: 'stand-in', note: 'A real scan of the brain of a mouse, frozen so fast that no ice could form. Two membranes face each other across a narrow gap. The round bubbles below bring the messengers. The golden ones are drawn in, and the colours are added.', sources: ['synapseScan'], motion: RELEASES },
      { from: -7.2, place: 'A receptor for messengers', truth: 'stand-in', note: `This protein sits in the membrane of the cell that listens, cut open lengthwise here. When messengers arrive, a channel through its middle opens. Every atom is where an electron microscope found it. Where in the synapse it sits is made up. ${BALLS}`, sources: ['proteinBank', 'packing'], motion: BENDS },
    ],
    about: 'A human brain on a bench in the garden. The bench is made up, and the brain is real: a person gave their body to science, and all of it was scanned with X-rays. Further in are scans of a piece of another human brain and of a mouse, and at the end a protein that helps us learn.',
    facts: [['Nerve cells', 'about 86 billion'], ['Synapses in a cubic millimetre', 'about 150 million'], ['Atoms in the receptor', '24,600, without hydrogen']],
    pair: ['Nitrogen to carbon', 0.132],
    known: 'Its place was measured with an electron microscope, in a receptor made after the human plan.',
    truth: 'stand-in',
    measured: protein('7EOS', 'Wang et al. 2021'),
    roles: {
      'half for glycine': 'It belongs to one of the two parts of the receptor that hold on to glycine. The channel only opens while glycine and glutamate are both there.',
      'half for glutamate': 'It belongs to one of the two parts of the receptor that hold on to glutamate, the most common messenger in the brain.',
      sugar: 'It is part of a sugar on the outside of the receptor. Many proteins on the skin of cells carry some.',
    },
    also: ['organ', 'organs', 'brain', 'human brain', 'nerve cell', 'neuron', 'synapse', 'receptor', 'cortex', 'grey matter', 'anatomy', 'bench'],
  },
  {
    name: 'heart',
    label: 'Heart',
    title: 'the heart',
    ...organ('heart', 1),
    life: 'beats',
    places: ['On the cut through a heart', 'Inside the wall of the heart', 'In the motor of a muscle'],
    steps: [
      { from: Infinity, truth: 'illustration', note: ORGANS_ARE_REAL, sources: [], still: IN_LIFE },
      { from: -0.35, truth: 'real', note: `A real scan of a whole human heart, made with the X-rays of a synchrotron. The red is muscle, which presses the blood through the body. The yellow around it is fat, and the smooth hollow is a way for the blood. ${BY_COMPUTER}`, sources: ['organAtlas'], motion: BEATS },
      { from: -1.7, truth: 'real', note: 'The same heart. This part of its wall was scanned once more, almost nine times as sharp. Muscle runs through it in thin sheets, with dark gaps in between that let them slide past each other. The colours are added.', sources: ['organAtlas'], motion: PULLS },
      { from: -2.45, place: 'Among fibres of muscle', truth: 'real', note: 'Still the same heart. Each fine thread is a chain of muscle cells, and they all run the same way. The colours are added.', sources: ['organAtlas'], motion: PULLS },
      { from: -3.45, place: 'Among the cells of a heart', truth: 'stand-in', note: 'A real scan with an electron microscope, of the heart of a young mouse. The striped cells are the muscle. The pale holes are the finest blood vessels, and the round bodies are nuclei. The colours are added.', sources: ['heartScan'], motion: PULLS },
      { from: -4.6, place: 'Inside a cell that beats', truth: 'stand-in', note: 'The same scan. The stripes are bundles of threads that pull on each other, and with each beat the stripes move closer together. The dark bodies beside them are mitochondria, which supply the energy, and the pale space is a fine blood vessel. The colours are added.', sources: ['heartScan'], motion: PULLS },
      { from: -6.0, place: 'Between the threads of a muscle', truth: 'partly', note: 'The scan ends here. Its smallest dots are 0.008 thousandths of a millimetre wide, as wide as one of the thin threads. So the threads are drawn in, in the usual sizes and as far apart as usual: the thick red ones are myosin, and the thin pale ones are actin. What comes next was measured on its own.', sources: ['heartScan'], motion: SLIDES },
      { from: -7.2, place: 'The motor of a muscle', truth: 'stand-in', note: `Myosin, in red, holds on to a thread of actin and pulls at it. Both are of a human heart. Every atom is where an electron microscope found it. How it lies in the opening is made up. ${BALLS}`, sources: ['proteinBank', 'packing'], motion: BENDS },
    ],
    about: 'A human heart on a bench in the garden. The bench is made up, and the heart is real: a person gave their body to science, and all of it was scanned with X-rays. Further in is a scan of the heart of a mouse, and at the end the motor that makes a human heart beat.',
    facts: [['Beats in a day', 'about 100,000'], ['Steps of one motor', 'about 0.00001 mm long'], ['Atoms in the motor and its thread', '23,228, without hydrogen']],
    pair: ['Magnesium to oxygen', 0.219],
    known: 'Its place was measured with an electron microscope, in proteins of a human heart.',
    truth: 'stand-in',
    measured: protein('8EFH', 'Doran et al. 2023'),
    roles: {
      'Mg myosin': 'It sits in the engine of the motor, and holds the fuel in place while that is being split.',
      'Mg actin': 'It holds the spent fuel in place inside a bead of actin.',
      myosin: 'It is part of myosin, the motor. Billions of billions of them pull at the same time when a heart beats.',
      actin: 'It is part of actin, the thread that the motor pulls at. It is made of beads in two twisted rows.',
      tropomyosin: 'It is part of tropomyosin, a cord along the thread. While the heart rests, it lies in the way of the motor.',
      'spent fuel': 'It is part of ADP, which is left of the fuel once it has been used. Once it falls out, the motor lets go and can take its next step.',
    },
    also: ['organ', 'organs', 'human heart', 'muscle', 'myosin', 'actin', 'mitochondria', 'heartbeat', 'anatomy', 'bench'],
  },
  {
    name: 'lung',
    label: 'Lung',
    title: 'the lung',
    ...organ('lung', 2),
    life: 'breathes',
    acts: [null, null, 'sweeps', 'lashes', 'slides'],
    places: ['On the cut through a lung', 'Inside the lung', 'In the wall of a tube'],
    steps: [
      { from: Infinity, truth: 'illustration', note: ORGANS_ARE_REAL, sources: [], still: IN_LIFE },
      { from: -0.35, truth: 'real', note: `A real scan of a whole human lung, the left one, made with the X-rays of a synchrotron. The holes are airways and blood vessels, which branch until they are finer than a hair. ${BY_COMPUTER}`, sources: ['organAtlas'], motion: INHALES },
      { from: -1.7, truth: 'real', note: 'The same lung. This part of it was scanned once more, ten times as sharp. The fine net is made of air sacs, and the thick walls belong to airways and vessels. The colours are added.', sources: ['organAtlas'], motion: INHALES },
      { from: -2.45, place: 'Between the air sacs', truth: 'real', note: 'Still the same lung. In the walls of the air sacs, thinner than a hair, the blood takes up oxygen and gives off carbon dioxide. The colours are added.', sources: ['organAtlas'], motion: INHALES },
      { from: -3.45, place: 'At the lining of an airway', truth: 'stand-in', note: 'A real scan with an electron microscope, of the lining of an airway of another person. Along its edge stands a fringe of tiny hairs, called cilia. They sweep out dust and germs. The colours are added.', sources: ['airwayScan'], motion: SWEEPS },
      { from: -4.5, place: 'Among cilia', truth: 'stand-in', note: 'The same scan. Each cilium is about 0.0003 mm thick, and beats some ten times a second while its cell is alive. The dark spots in the cell below are mitochondria, which supply the energy. The colours are added.', sources: ['airwayScan'], motion: SWEEPS },
      { from: -5.8, place: 'Inside a cilium', truth: 'stand-in', note: 'A real scan of the tail of a sperm cell of a mouse, frozen so fast that no ice could form. It is built like a cilium, with some thick fibres added. The long bands are tubes that slide along each other to bend it. The colours are added.', sources: ['tailScan'], motion: SLIPS },
      { from: -7.2, place: 'A tube in a cilium', truth: 'stand-in', note: `One of the nine double tubes in a cilium, of a human airway. It is cut open lengthwise, so that you look in. Every atom is where an electron microscope found it. ${BALLS}`, sources: ['proteinBank', 'packing'], motion: BENDS },
    ],
    about: 'A human lung on a bench in the garden. The bench is made up, and the lung is real: a person gave their body to science, and all of it was scanned with X-rays. Further in are scans of the airway of another person and of a tail that is built like the hairs in there, and at the end a tube out of such a hair.',
    facts: [['Air sacs in two lungs', 'about 480 million'], ['Cilia on one cell', 'about 200'], ['Atoms in this piece of the tube', '1,265,783, without hydrogen. The 41,354 at the opening are drawn']],
    pair: ['Magnesium to oxygen', 0.214],
    known: 'Its place was measured with an electron microscope, in cilia of a human airway.',
    truth: 'stand-in',
    measured: protein('7UNG', 'Gui et al. 2022'),
    roles: {
      'Mg fuel': 'It holds a molecule of fuel in place between two bricks of the tube.',
      'alpha tubulin': 'It is part of alpha tubulin, one of the two kinds of brick that the wall of the tube is made of.',
      'beta tubulin': 'It is part of beta tubulin, one of the two kinds of brick that the wall of the tube is made of.',
      fuel: 'It is part of GTP or of what is left of it. The bricks need it to join up into a tube.',
      'protein inside the tube': 'It is part of one of more than thirty other proteins. They line the tube, so that it does not break when the cilium beats.',
    },
    also: ['organ', 'organs', 'human lung', 'lungs', 'alveoli', 'air sac', 'airway', 'cilia', 'cilium', 'microtubule', 'tubulin', 'anatomy', 'bench'],
  },
  {
    name: 'kidney',
    label: 'Kidney',
    title: 'the kidney',
    ...organ('kidney', 3),
    places: ['On the cut through a kidney', 'Inside the kidney', 'Between threads of collagen'],
    steps: [
      { from: Infinity, truth: 'illustration', note: ORGANS_ARE_REAL, sources: [], still: IN_LIFE },
      { from: -0.35, truth: 'real', note: `A real scan of a whole human kidney, made with the X-rays of a synchrotron. The blood is filtered in its outer rim, and the hollows inside gather the urine. ${BY_COMPUTER}`, sources: ['organAtlas'], still: QUIET_KIDNEY },
      { from: -1.7, truth: 'real', note: 'The same kidney. This part of it was scanned once more, four times as sharp. Fine tubes run through it side by side, and the large holes are blood vessels. The colours are added.', sources: ['organAtlas'], still: QUIET_KIDNEY },
      { from: -2.55, place: 'Among filters and tubes', truth: 'real', note: 'Still the same kidney, scanned for a third time and even sharper. The round bodies are filters, each a tangle of blood vessels finer than a hair. The red cells in the one in the middle are drawn in, and the colours are added.', sources: ['organAtlas'], motion: RUNS_THROUGH },
      { from: -3.4, place: 'At a filter of a kidney', truth: 'stand-in', note: 'A real scan with an electron microscope, of a whole filter of a mouse. It is about a third as wide as one of ours. Blood runs through the pale loops in it, and what they let through gathers around them. The round red cells that move are drawn in, and the colours are added.', sources: ['filterScan'], motion: RUNS_THROUGH },
      { from: -4.5, place: 'At the wall of a tiny vessel', truth: 'stand-in', note: 'A real scan of a filter of another mouse. The pale rooms are vessels and the space around them. Cells wrap around the vessels with rows of small feet, and only water and small molecules get past. The red cells are drawn in, and the colours are added.', sources: ['filterScan'], motion: SQUEEZES },
      { from: -5.3, place: 'In the wall that filters', truth: 'stand-in', note: 'The same scan. On the right is the inside of the vessel, and on the left are the feet of a cell. The even grey band between them is a mat of protein, which holds back whatever is large. What moves is drawn in, larger than it is, and the colours are added.', sources: ['filterScan'], motion: FILTERS },
      { from: -7.2, place: 'In the mat of a filter', truth: 'stand-in', note: `The ends of threads of collagen, which the mat is woven from, by the human plan. Every atom is where X-rays found it, in a crystal. In the mat they lie less neatly. ${BALLS}`, sources: ['proteinBank', 'packing'], motion: BENDS },
    ],
    about: 'A human kidney on a bench in the garden. The bench is made up, and the kidney is real: a person gave their body to science, and all of it was scanned with X-rays. Further in are scans of the filters of two mice, and at the end the protein that the filter is woven from.',
    facts: [['Filters in one kidney', 'about a million'], ['Water that passes them in a day', 'about 180 litres, nearly all of which is taken back'], ['Atoms in one block of the crystal', '50,176, without hydrogen']],
    pair: ['Chlorine to oxygen', 0.312],
    known: 'Its place was measured with X-rays, in a crystal of human collagen.',
    truth: 'stand-in',
    measured: protein('6WKU', 'Boudko et al. 2021'),
    roles: {
      'Cl collagen': 'It is a chloride, as in table salt. Several of them hold the ends of two threads together. Without chloride the mat falls apart.',
      collagen: 'It is part of the end of a thread of collagen, where it joins up with the next one. People in whom it is built wrongly can lose their kidneys.',
      water: 'It belongs to a molecule of water. Its two hydrogen atoms were not seen.',
      glycol: 'It is part of a glycol from the liquid that the crystal grew in. There is none in a kidney.',
    },
    also: ['organ', 'organs', 'human kidney', 'glomerulus', 'filter', 'collagen', 'urine', 'nephron', 'anatomy', 'bench'],
  },
  {
    name: 'apple',
    label: 'Rotten apple',
    title: 'the rotten apple',
    stand: 'bin',
    height: 1.2,
    ...whole('apple', ON_COMPOST, ON_COMPOST.floor),
    laid: [{ relief: 0.3 }, { relief: 0.25 }, { relief: 0 }, { relief: 0 }, { relief: 0.5 }, { relief: 0.6 }],
    life: 'rots',
    stirs: [null, null, null, null, null, { far: 0.009, wide: 0.1, pace: 1.3 }],
    box: { half: new Vector3(0.52, 0.52, 0.44), middle: new Vector3(0, 0, 0.44) },
    grab: { half: new Vector3(0.265, 0.52, 0.44), middle: new Vector3(-0.255, 0, 0.44) },
    places: ['On the cut through a rotten apple', 'Inside the rotten apple', 'Inside the enzyme that makes vinegar'],
    steps: [
      { from: Infinity, truth: 'illustration', note: 'The homestead and the compost are made up. The apple on it is not: it was scanned as a whole. Keep zooming in, all the way to the atoms.', sources: [], still: ROT_LATER },
      { from: -0.35, truth: 'real', note: 'A real X-ray scan of a whole apple that went bad in a store. The rot is brown here. It seems to have come in where the flower once was, and has eaten caves into the flesh. Above them are a seed and the stem. It was cut only on the computer, and the colours follow photographs of the same apple.', sources: ['appleScan'], motion: ROTS },
      { from: -2.15, place: 'In the bruise of an apple', truth: 'stand-in', note: 'A real picture of a bruise in another apple, taken through a microscope. A blow broke the cells in the dark band, and they died. Rot finds its way in most easily where an apple is hurt. The dead cells were dyed to show them, and here they are brown.', sources: ['bruisePicture'], still: DEAD_CELLS },
      { from: -2.75, place: 'Between the cells of an apple', truth: 'stand-in', note: 'A real picture of a thin slice of another, healthy apple, taken through a microscope. Each round room is a cell that was full of juice, two or three times as wide as a hair. The gaps between them hold air, and so apples float. The colours are added.', sources: ['fleshPicture'], still: ASLEEP },
      { from: -3.4, place: 'In an empty cell', truth: 'stand-in', note: 'A real scan with an electron microscope, of one cell in the flesh of another ripe apple. It was dried and broken open, so only its thin wall is left. The colours are added.', sources: ['appleCellScan'], still: EMPTY },
      { from: -4, place: 'Among threads of mould', truth: 'stand-in', note: 'A real scan with an electron microscope, of a wound in an apple, a day after spores of blue mould got in. The long threads are the mould, and the ball is a spore. The foam seems to come from the mould too, and to help it into the apple. The colours are added.', sources: ['mouldScan'], motion: GROWS },
      { from: -4.9, place: 'Among bacteria that make vinegar', truth: 'stand-in', note: 'A real scan with an electron microscope, of bacteria that live on rotting fruit and turn alcohol into vinegar. These grew in a laboratory and were frozen. The smooth ones are alive, and the two dark, crumbled ones on the left are dead. The threads between them are cellulose, which they spin. The colours are added.', sources: ['vinegarScan'], motion: SPINS },
      { from: -5.5, place: 'At the skin of a bacterium', truth: 'stand-in', note: 'The same slice of ice, scanned twice as sharp. Two thin skins wrap the bacterium, one inside the other. On the outer one lies a ribbon of cellulose that it has just spun. The colours are added.', sources: ['vinegarScan'], motion: JIGGLES },
      { from: -7.2, truth: 'stand-in', note: `The enzyme that starts to turn alcohol into vinegar. It sits on the inner skin of a relative of these bacteria. Every atom is where an electron microscope found it. Hydrogen and all that is around it are left out. ${BALLS}`, sources: ['proteinBank', 'packing'], motion: BENDS },
    ],
    about: 'Half a rotten apple on the compost. The compost is made up, and the apple is real: it is one of 120 that were scanned with X-rays after eight months in a store. Most were still fine, and this one got the worst mark there was. Further in are pictures of other apples, of the mould that spoils them, and of bacteria that make vinegar. Zooming in leads to the enzyme that they do it with.',
    facts: [['Air in a healthy apple', 'about a quarter of it'], ['Time in the store', 'eight months, at 4 °C'], ['Atoms in one of the enzymes', '9,943, without hydrogen']],
    pair: ['Calcium to oxygen', 0.216],
    known: 'Its place was measured with an electron microscope, in the enzyme of a relative of these bacteria.',
    truth: 'stand-in',
    measured: protein('8GY2', 'Adachi et al. 2023'),
    roles: {
      'Ca engine': 'It is the calcium in the middle of the engine. It holds the alcohol in place, and makes it easier to pull hydrogen off it.',
      engine: 'It is part of PQQ, the engine of this enzyme. It takes two electrons from each molecule of alcohol.',
      haem: 'It is part of one of four haems, flat rings that hold an iron. The electrons jump from one iron to the next.',
      'carrier of electrons': 'It is part of ubiquinone, a molecule in the skin of the bacterium. It picks up the electrons at the end of the wire.',
      'large part': 'It is part of the largest of three proteins that make up the enzyme. The alcohol goes in here.',
      'part with the wire': 'It is part of the protein that holds three of the four irons. Through them electrons run like through a wire.',
      'small part': 'It is part of the smallest of three proteins that make up the enzyme. It lies against the largest one.',
    },
    also: ['apple', 'rot', 'rotten', 'mould', 'mold', 'blue mould', 'penicillium', 'fungus', 'spore', 'fruit', 'bruise', 'vinegar', 'cellulose', 'bacteria', 'bacterium'],
  },
];
