import { Vector3 } from 'three';
import { Crystal, type AtomLook, type CrystalData, type Skin } from '@universe/layers';
import type { SourceKey } from './credits';
import CRYSTALS from './crystals.json';
import type { Truth } from './details';
import MOLECULES from './molecules.json';
import PICTURES from './pictures.json';

/**
 * Things to zoom into, that stand near the place the view starts from. The things are made up. What
 * they are made of was measured, as far as anybody has.
 */
export type ThingName = 'salt' | 'sand' | 'iron' | 'rock' | 'glass' | 'concrete' | 'leaf' | 'grass' | 'petal' | 'hair';

/** What stands on one spot of the ground. Some carry more than one thing. */
export type StandName = 'table' | 'sandpit' | 'gate' | 'path' | 'frame' | 'tree' | 'bed';
export const STANDS: readonly StandName[] = ['table', 'sandpit', 'gate', 'path', 'frame', 'tree', 'bed'];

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
  /** The middle of the opening, from the spot on the ground where the thing stands, in metres. */
  spot: Vector3;
  /** Which way out of the surface is, in the axes of the garden. */
  outward: 'up' | 'front';
  /** How far below the surface the middle of the opening is, in micrometres. */
  depth: number;
  skin?: Skin;
  /** On the walls of the opening, from the widest to the narrowest, in micrometres. */
  pictures: { file: string; width: number }[];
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
const CARBON: Record<string, number> = { chlorophyll: 0x4fa348, carotene: 0xe39b3a, fat: 0xb5ac92, 'carrier of electrons': 0xc67f5c, protein: 0x8b919b, pigment: 0xb14fc0, keratin: 0x9a7f68 };

const crystal = (name: keyof typeof CRYSTALS, elements: string[], square = false) => new Crystal(CRYSTALS[name] as CrystalData, elements.map((element) => LOOKS[element]!), square);
/** Something with so many atoms that they come in a file of their own. */
const molecule = (name: keyof typeof MOLECULES) => {
  const data = MOLECULES[name] as CrystalData;
  const looks = data.kinds!.map(([element, part]): AtomLook => ({ ...LOOKS[element!]!, ...(part && { part }), ...(element === 'C' && part && { color: CARBON[part]! }) }));
  return new Crystal(data, looks, false);
};
const entry = (name: keyof typeof CRYSTALS, by: string): ThingFacts['measured'] => {
  const { entry: number } = CRYSTALS[name] as CrystalData;
  return { source: 'crystallography', name: `${by}, entry ${number}`, page: `${number}.html` };
};
const protein = (number: string, by: string): ThingFacts['measured'] => ({ source: 'proteinBank', name: `${by}, entry ${number}`, page: `structure/${number}` });
const pictures = (name: keyof typeof PICTURES) => PICTURES[name] as { depth: number; pictures: ThingFacts['pictures'] };

const SMOOTH = 'Smaller than a wave of light, so nothing here has a colour. The lines are drawn in, to show how far you are. Keep zooming in.';
const BALLS = 'The balls and their colours are a convention.';
const OTHER_CRYSTAL = 'Its place was measured with X-rays, in another crystal of the same kind.';
const MADE_UP = 'The table, the sandpit, the gate and everything else that opens up here are made up. Double-click one and keep zooming in, all the way to its atoms.';

/** The way into a perfect crystal. */
const intoCrystal = (outside: string): Step[] => [
  { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [] },
  { from: -1.3, truth: 'partly', note: outside, sources: ['crystallography'] },
  { from: -6.3, truth: 'partly', note: SMOOTH, sources: ['crystallography'] },
  { from: -7.3, truth: 'stand-in', note: `Every atom is where X-rays found it, in another crystal of the same kind. ${BALLS}`, sources: ['crystallography'] },
];
const GRAIN = 'The shape of this grain is made up. An opening lets you in. Its atoms lie the way they were measured.';

export const THINGS: readonly ThingFacts[] = [
  {
    name: 'salt',
    label: 'Salt',
    title: 'a grain of salt',
    stand: 'table',
    places: ['On the table', 'A grain of salt', 'Inside the salt'],
    steps: intoCrystal(GRAIN),
    crystal: crystal('salt', ['Na', 'Cl'], true),
    spot: new Vector3(0.18, -0.12, 0.76025),
    outward: 'up',
    depth: 50,
    pictures: [],
    box: { half: new Vector3(0.6, 0.4, 0.42), middle: new Vector3(0, 0, 0.42) },
    // The right side of the table. The left one belongs to the hair.
    grab: { half: new Vector3(0.325, 0.4, 0.42), middle: new Vector3(0.275, 0, 0.42) },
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
    steps: intoCrystal(GRAIN),
    crystal: crystal('sand', ['Si', 'O']),
    spot: new Vector3(0, 0, 0.1603),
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
    steps: intoCrystal('The shapes of these crystals are made up. An opening lets you in. Their atoms lie the way they were measured.'),
    crystal: crystal('iron', ['Fe'], true),
    spot: new Vector3(0, -0.02, 1.08),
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
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [] },
      { from: -0.6, truth: 'illustration', note: 'Granite: pink and white feldspar, grey quartz and black mica. Their usual sizes and shares are known, but these grains are drawn in.', sources: [] },
      { from: -3.2, truth: 'partly', note: 'An opening in a crystal of pink feldspar. The opening is made up. The atoms in it lie the way they were measured.', sources: ['crystallography'] },
      { from: -6.3, truth: 'partly', note: SMOOTH, sources: ['crystallography'] },
      { from: -7.3, truth: 'stand-in', note: `Every atom is where X-rays found it, in another crystal of the same kind. Aluminium and silicon take turns in some places, and here the more common one is drawn. ${BALLS}`, sources: ['crystallography'] },
    ],
    crystal: crystal('rock', ['K', 'Al', 'Si', 'O']),
    spot: new Vector3(0.68, 0.05, 0.5),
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
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [] },
      { from: -0.6, truth: 'illustration', note: 'A lid of glass on a box of seedlings, with a small chip in it. All of it is made up.', sources: [] },
      { from: -3.2, truth: 'illustration', note: 'An opening in the glass, which is the same all through. The lines are drawn in, to show how far you are.', sources: [] },
      { from: -6.3, truth: 'illustration', note: SMOOTH, sources: [] },
      { from: -7.3, truth: 'simulated', note: `Glass has no pattern that repeats, so nobody can measure where each atom is. A computer melted a tiny block of quartz and cooled it down again, and this is what came out. ${BALLS}`, sources: ['silicaForces'] },
    ],
    crystal: molecule('glass'),
    spot: new Vector3(0.12, -0.1, 0.35),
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
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [] },
      { from: -0.6, truth: 'illustration', note: 'Pebbles and sand, held together by cement. All of them are drawn in, in the usual sizes.', sources: [] },
      { from: -3.8, truth: 'stand-in', note: 'A real X-ray scan of another piece of hardened cement. White has not met water yet, light grey is calcium hydroxide, darker grey is the glue of cement, and black is air.', sources: ['cementScan'] },
      { from: -5.6, place: 'A crystal of calcium hydroxide', truth: 'partly', note: 'This light grey crystal is where the scan has one. It is too fine for the scan from here on, so the lines are drawn in, to show how far you are.', sources: ['cementScan', 'crystallography'] },
      { from: -7.3, truth: 'stand-in', note: `Every atom is where it was measured, in another crystal of calcium hydroxide. The glue around it has no such order. ${BALLS}`, sources: ['crystallography'] },
    ],
    crystal: crystal('concrete', ['Ca', 'O', 'H']),
    spot: new Vector3(-0.11, 0, 0.05),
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
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [] },
      { from: -0.6, truth: 'illustration', note: 'The top of a maple leaf. Its veins, the cells of its skin and the pores between them are drawn in.', sources: [] },
      { from: -3.3, truth: 'stand-in', note: 'A real X-ray scan of another maple leaf. Green are its cells, dark is the air between them, and pale are the veins. The colours are added.', sources: ['leafScans'] },
      { from: -4.6, place: 'Among the cells of a leaf', truth: 'stand-in', note: `A real scan with an electron microscope, of a relative of tobacco. The dark green bodies are chloroplasts, where a leaf turns light into sugar. The colours are added.`, sources: ['cellScan'] },
      { from: -5.5, place: 'Inside a chloroplast', truth: 'stand-in', note: 'A real scan of a chloroplast of tobacco. The dark stacks are membranes full of chlorophyll, and the large smooth body is starch. The colours are added.', sources: ['chloroplastScan'] },
      { from: -6.6, place: 'In a stack of membranes', truth: 'partly', note: 'The membranes lie too close together for this scan. The lines are drawn in, to show how far you are. Keep zooming in.', sources: ['chloroplastScan', 'proteinBank'] },
      { from: -7.3, place: 'Photosystem II', truth: 'stand-in', note: `The machine that splits water with light, here from a pea. Every atom is where an electron microscope found it. Only the first few layers at the opening are drawn. ${BALLS}`, sources: ['proteinBank'] },
    ],
    crystal: molecule('leaf'),
    spot: new Vector3(0.009, 0, 1.05),
    outward: 'up',
    skin: 'leaf',
    ...pictures('leaf'),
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
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [] },
      { from: -0.6, truth: 'illustration', note: 'A blade of grass that bends over. Its cells lie in rows, and are drawn in.', sources: [] },
      { from: -3.4, truth: 'stand-in', note: 'A real X-ray scan of reed grass. The pale outside is its skin, green are the cells inside, and dark is the air between them. The colours are added.', sources: ['leafScans'] },
      { from: -4.6, place: 'Among the cells', truth: 'stand-in', note: 'A real scan with an electron microscope, of a relative of tobacco, because none of grass was found. The way in leads to the wall between a cell and the air. The colours are added.', sources: ['cellScan'] },
      { from: -5.6, place: 'The wall of a cell', truth: 'stand-in', note: 'A real scan of the wall of a cell of tobacco. Such walls keep a blade of grass upright. They are woven out of threads of cellulose, too thin to see here.', sources: ['chloroplastScan'] },
      { from: -6.7, place: 'Inside the wall of a cell', truth: 'partly', note: 'Threads of cellulose are only about 3 nm thick. From here on it is drawn as one large crystal. The lines show how far you are.', sources: ['chloroplastScan', 'crystallography'] },
      { from: -7.3, truth: 'stand-in', note: `Long chains of sugar, side by side. Every atom is where it was measured, in a purer and larger crystal of cellulose. ${BALLS}`, sources: ['crystallography'] },
    ],
    crystal: crystal('grass', ['C', 'O', 'H']),
    spot: new Vector3(-0.32, -0.12, 0.2),
    outward: 'up',
    skin: 'grass',
    ...pictures('grass'),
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
    roles: { C: 'It is part of a ring of sugar. Many such rings in a row make a chain of cellulose.', O: 'It is part of a sugar, or links one sugar to the next.', H: 'It is bound to one atom of carbon or oxygen. Those on oxygen hold on to the chain next to it.' },
    also: ['blade of grass', 'lawn', 'reed', 'cellulose', 'cell wall', 'sugar', 'carbon', 'flower bed'],
  },
  {
    name: 'petal',
    label: 'Flower petal',
    title: 'the petal of the flower',
    stand: 'bed',
    places: ['On the flower', 'Among the cells of a petal', 'In the sap of a petal'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [] },
      { from: -0.6, truth: 'illustration', note: 'A flower with five petals. All of it is drawn in.', sources: [] },
      { from: -3.6, truth: 'stand-in', note: 'A real scan with a light microscope, of a petal of Gilia stellata. Each cell stands up like a cone. One of them is cut open. The violet is added.', sources: ['petalScan'] },
      { from: -5.1, place: 'Inside a cell of a petal', truth: 'partly', note: 'Most of a cell is a bubble of clear sap, with the pigment in it. The scan shows no more from here on, so the lines are drawn in, to show how far you are.', sources: ['petalScan'] },
      { from: -7.3, truth: 'simulated', note: `Atoms in a liquid never stay in place. A computer let one molecule of a red pigment float in water, and this is a single moment of it. In a petal the pigment also carries sugars. ${BALLS}`, sources: ['waterForces', 'proteinBank'] },
    ],
    crystal: molecule('petal'),
    spot: new Vector3(0.3, -0.08, 0.3),
    outward: 'up',
    skin: 'petal',
    ...pictures('petal'),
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
    title: 'the hair in the brush',
    stand: 'table',
    places: ['On the hairbrush', 'The end of a hair', 'Inside keratin'],
    steps: [
      { from: Infinity, truth: 'illustration', note: MADE_UP, sources: [] },
      { from: -0.6, truth: 'illustration', note: 'A hairbrush with a hair in it that stands up, 0.07 mm thick. All of it is made up.', sources: [] },
      { from: -3.5, truth: 'illustration', note: 'The cut end of the hair: a shell of overlapping scales, and long cells inside. It is drawn, in the usual sizes, because no scan of it was found that may be used.', sources: [] },
      { from: -5.1, place: 'Inside a cell of the hair', truth: 'illustration', note: 'Bundles of threads, cut across. The black grains are melanin, which gives hair its colour. All of it is drawn, in the usual sizes.', sources: [] },
      { from: -6.1, place: 'Inside a bundle', truth: 'illustration', note: 'Threads of keratin, about 7 nm thick, cut across. They are drawn, in the usual sizes.', sources: [] },
      { from: -7.3, truth: 'stand-in', note: `Keratin of skin, a close relative of that of hair. Every atom is where X-rays found it in a crystal, where the molecules are packed in another way than in a hair. ${BALLS}`, sources: ['proteinBank'] },
    ],
    crystal: molecule('hair'),
    spot: new Vector3(-0.27, -0.12, 0.806),
    outward: 'up',
    skin: 'hair',
    ...pictures('hair'),
    beyondLight: true,
    box: null,
    grab: { half: new Vector3(0.275, 0.4, 0.43), middle: new Vector3(-0.325, 0, 0.43) },
    height: 1.0,
    about: 'A hairbrush on the garden table, with one hair that stands up. Everything down to the threads inside the hair is drawn, in sizes that were measured by others. Only the atoms are real.',
    facts: [['Thickness', '0.07 mm'], ['Threads of keratin', 'about 7 nm thick']],
    pair: ['Sulphur to sulphur', 0.204],
    known: 'Its place was measured with X-rays, in keratin of skin. Hair has kinds of its own.',
    truth: 'stand-in',
    measured: protein('3TNU', 'Lee et al. 2012'),
    roles: {
      'S keratin': 'It is part of keratin. Hair has many pairs of sulphur atoms that tie one molecule to the next, and they make it strong.',
      keratin: 'It is part of keratin, the protein that hair, nails and skin are made of.',
      water: 'It belongs to a molecule of water in the crystal. Its two hydrogen atoms were not seen.',
    },
    also: ['hairbrush', 'brush', 'keratin', 'protein', 'sulphur', 'melanin'],
  },
];
