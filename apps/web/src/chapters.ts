import { DINOSAURS_ENDED, EARTH_BEGAN, FIRST_SOLIDS, MOON_CAME, YEAR } from '@universe/layers';
import type { Truth } from './details';
import { CLEAR, FIRST } from './timeline';

/** What happened in a stretch of time. It lasts until the next one. */
export interface Chapter {
  /** Seconds since its story began. */
  from: number;
  title: string;
  text: string;
  /** What of it is real, and what is not. */
  truth: Truth;
  note: string;
}

const MILLION = 1e6 * YEAR;
const BILLION = 1e9 * YEAR;

const FOG = {
  truth: 'partly',
  note: 'The age, the heat, the width and the colour are worked out from the universe that Planck measured. The ripples are made up, about as wide as they were but drawn far stronger.',
} as const;
const DARK = {
  truth: 'partly',
  note: 'Within 740 million light-years of us, gravity was made to form the clusters that are really there. All matter farther out is made up, and so are lumps smaller than 25 million light-years. Nobody can see it, so its colours are made up too.',
} as const;
const LIGHTS = {
  truth: 'partly',
  note: 'Each dot of light is a real galaxy. How matter moved is worked out near us, but made up farther out and for small lumps. When each galaxy lit up is made up, but the number of them follows what was measured.',
} as const;

const BUBBLES = {
  truth: 'partly',
  note: 'Where the gas cleared first is worked out from how matter was spread, and when from what Planck measured. Nobody has seen it yet. Its colours are made up.',
} as const;
const FLARES = {
  truth: 'partly',
  note: 'Each dot of light is a real galaxy. How many shone, and how brightly quasars did, follows what was measured. Which ones, when, and for how long is made up.',
} as const;

export const CHAPTERS: readonly Chapter[] = [
  { from: FIRST, title: 'Too hot for anything', text: 'Quarks, electrons and light fly about, far too hot to hold together. There is no middle and no edge: it was like this everywhere. What came before, nobody knows.', ...FOG },
  { from: 2e-5, title: 'Protons and neutrons', text: 'It has cooled enough for quarks to hold together, three by three. That makes protons and neutrons, of which all atoms are built.', ...FOG },
  { from: 10, title: 'The first nuclei', text: 'Protons and neutrons join, mostly to form helium. After twenty minutes it is too cool for that. A quarter of all ordinary matter has been helium ever since.', ...FOG },
  { from: 1200, title: 'Glowing fog', text: 'Light cannot go far, because it keeps hitting electrons. Sound runs through the fog and leaves ripples, from which everything later grows.', ...FOG },
  { from: CLEAR, title: 'It becomes clear', text: 'Electrons and nuclei have joined to form atoms, and nothing stops the light any more. It still arrives here today, as the oldest light there is.', ...FOG },
  { from: 3 * MILLION, title: 'The dark ages', text: 'The glow is now too red for eyes, and there are no stars yet. Slowly, matter gathers wherever there was a little more of it.', ...DARK },
  { from: 200 * MILLION, title: 'The first lights', text: 'Gas falls together and lights up as stars. The earliest galaxy found so far shone 280 million years after the Big Bang.', ...LIGHTS },
  { from: 480 * MILLION, title: 'The gas clears', text: 'Light from the first galaxies tears the atoms between them apart again. Clear bubbles grow around them, until all have joined after about 900 million years.', ...BUBBLES },
  { from: BILLION, title: 'A web takes shape', text: 'Matter flows out of the empty places into threads, and along those into knots. Galaxies light up where it is thickest.', ...LIGHTS },
  { from: 2.5 * BILLION, title: 'The busiest time', text: 'Never before or since did so many stars form: about nine times as many each year as today. Black holes in the middle of galaxies feed as well, and flare up as quasars.', ...FLARES },
  { from: 5 * BILLION, title: 'Clusters gather', text: 'Galaxies stream along the threads and fall into clusters. Around us, those of Virgo, Coma and Perseus come together.', ...LIGHTS },
  { from: 7.6 * BILLION, title: 'Space grows faster again', text: 'Until now, gravity slowed the growth of space. From here on it speeds up, and nobody knows why. The web still grows, but more and more slowly.', ...LIGHTS },
  { from: 9.2 * BILLION, title: 'The Sun is born', text: 'In one galaxy among all these, a cloud of gas falls together and becomes the Sun. What is left over becomes the Earth and the other planets.', ...LIGHTS },
  { from: 13.5 * BILLION, title: 'Today', text: 'Every galaxy is where it has been measured. Close this to go on from here, down to the street you live in.', ...LIGHTS },
];

const GATHERS = {
  truth: 'illustration',
  note: 'How our galaxy came together is an illustration. When it happened was measured from the ages of its stars. The paths and shapes of what joined it are made up.',
} as const;
const TURNS = {
  truth: 'illustration',
  note: 'The dots end up where the page shows them today, and go round as fast as measured. When each lit up is made up, and so is how the arms looked back then.',
} as const;

/** How the Milky Way came to be. */
export const GALAXY_CHAPTERS: readonly Chapter[] = [
  { from: 200 * MILLION, title: 'Gas gathers', text: 'Matter that nobody can see has drawn together, and gas falls into it from all sides. In the middle, the first stars of what will be our galaxy light up.', ...GATHERS },
  { from: 500 * MILLION, title: 'Small galaxies join', text: 'It does not grow alone. Small galaxies nearby fall in one after another, and their stars are scattered all around.', ...GATHERS },
  { from: 800 * MILLION, title: 'A thick disc', text: 'Gas that falls in keeps turning and settles into a disc. It is thick, small and unruly, with new stars in clumps. The oldest stars of our disc are 13 billion years old.', ...GATHERS },
  { from: 2.1 * BILLION, title: 'The great merger', text: 'A galaxy a quarter as heavy as ours falls in: Gaia-Enceladus. It is torn apart 11 billion years ago. Its gas makes many new stars, and its own stars still fly around us.', ...GATHERS },
  { from: 3.6 * BILLION, title: 'It calms down', text: 'No other large galaxy has joined since. Gas keeps falling in, farther and farther out, and the disc grows from the inside outwards.', ...GATHERS },
  { from: 5 * BILLION, title: 'A bar in the middle', text: 'The stars in the middle line up into a long bar, about 8 billion years ago. Around it a thin, calm disc forms, the one that we live in.', ...TURNS },
  { from: 7.5 * BILLION, title: 'Sagittarius comes by', text: 'A dwarf galaxy dives through the disc, 5.7 billion years ago. More stars form than usual, perhaps because of it. It has come back several times, and loses a trail of stars on its way.', ...TURNS },
  { from: 9.2 * BILLION, title: 'The Sun is born', text: 'In one of countless clouds, 4.57 billion years ago. Since then, the Sun has gone round the middle of the galaxy about twenty times.', ...TURNS },
  { from: 11 * BILLION, title: 'Arms come and go', text: 'Arms are where gas is crowded and new, blue stars light up. Stars pass through them. More of them than usual formed 1.9 and 1 billion years ago.', ...TURNS },
  { from: 12.7 * BILLION, title: 'A new neighbour', text: 'The Large Magellanic Cloud arrives, probably for the first time. It is about a tenth as heavy as our galaxy, and will join it one day.', ...TURNS },
  { from: 13.6 * BILLION, title: 'Today', text: 'A disc of some hundred billion stars with a bar and arms. Close this to go on from here, down to the street you live in.', ...TURNS },
];

const CLOUD = {
  truth: 'illustration',
  note: 'This is an illustration. How clouds like this fall together is known from others that do so now. The stars behind are those of today.',
} as const;
const DISC = {
  truth: 'illustration',
  note: 'This is an illustration. The times are measured from meteorites. The planets are drawn far too large, and go round far slower than they would at this pace. The stars behind are those of today.',
} as const;
const WORLDS = {
  truth: 'illustration',
  note: 'This is an illustration. Nobody knows which small worlds there were, or their paths. The planets end up where they are today. They are drawn far too large, and go round far slower than they would at this pace.',
} as const;

/** How the Sun and its planets came to be. */
export const SYSTEM_CHAPTERS: readonly Chapter[] = [
  { from: 0, title: 'A cloud falls together', text: 'A cold, dark cloud of gas and dust in the Milky Way, hundreds of times as wide as the path of Neptune will be. It has become too heavy to hold itself up, and falls in on itself.', ...CLOUD },
  { from: 70_000 * YEAR, title: 'A star in the dust', text: 'In the middle, it gets hot: the Sun begins to glow. What falls in keeps turning, ever faster, and spreads into a disc. Two jets of gas shoot out along its axis.', ...CLOUD },
  { from: FIRST_SOLIDS, title: 'The first grains', text: 'Near the young Sun, it is so hot that rock is gas. Where that cools, the first solid grains form. Some have come down to us in meteorites: they are 4,567 million years old.', ...DISC },
  { from: 500_000 * YEAR, title: 'Dust becomes rock', text: 'Grains stick together to form pebbles, and swarms of those fall together into rocks many kilometres across. Farther out, where it is cold, there is ice as well.', ...DISC },
  { from: 1.1 * MILLION, title: 'Jupiter gets ahead', text: 'Within a million years, its core is as heavy as 20 Earths. It clears a gap in the disc, which keeps what is inside apart from what is outside. Meteorites still show that.', ...DISC },
  { from: 3.6 * MILLION, title: 'The gas is gone', text: 'Jupiter and Saturn have wrapped themselves in thick layers of gas, just in time: after about 4 million years, light and wind from the Sun have blown the rest away.', ...DISC },
  { from: 8 * MILLION, title: 'The giants move', text: 'The large planets pull at each other until their paths shift. Neptune moves far out and scatters the icy worlds there. It was within the first 100 million years, but nobody knows when.', ...WORLDS },
  { from: 25 * MILLION, title: 'Worlds collide', text: 'Near the Sun, dozens of small worlds have formed, as large as the Moon or Mars. They cross paths and crash together. Mars got its size early and was left out. The Earth is still growing.', ...WORLDS },
  { from: 65 * MILLION, title: 'The Moon', text: 'A world about as large as Mars hits the Earth. From what is thrown up, the Moon forms. That was between 50 and 150 million years after the beginning.', ...WORLDS },
  { from: 163 * MILLION, title: 'Oceans', text: 'The Earth has cooled down, and it rains. A tiny crystal from Australia, 4.4 billion years old, seems to have formed where there was water.', ...WORLDS },
  { from: 300 * MILLION, title: 'A long calm', text: 'What was left over has hit something, or is far away. The planets keep to their paths, and the Sun slowly gets brighter: by almost half until today.', ...WORLDS },
  { from: 4.45 * BILLION, title: 'Today', text: 'Eight planets, and belts of what was never used. Each planet is where it is right now. Close this to go on from here, down to the street you live in.', ...WORLDS },
];

const MELTED = {
  truth: 'illustration',
  note: 'This is an illustration. When it happened is measured from rocks of the Moon and from meteorites, to within some ten million years. What it looked like is worked out from how rock melts and cools.',
} as const;
const BLOW = {
  truth: 'illustration',
  note: 'This is an illustration. How the two ran into each other is from our own simulation of the likeliest blow, with 45,000 pieces of rock and iron. It took about a day, and is shown far too slow. The disc and all colours are made up.',
} as const;
const EARLY = {
  truth: 'illustration',
  note: 'This is an illustration. Only a few rocks are left from this time, so the shapes of land and where it was are made up. The dates are measured from the rocks. Clouds are made up in every chapter.',
} as const;
const DRIFT = {
  truth: 'partly',
  note: 'Where the continents were is worked out from the magnetism in old rocks (Cao et al. 2024). Their coasts and hills are made up, and nobody knows how far east or west they were. The clouds are made up as well.',
} as const;
const MAPPED = {
  truth: 'partly',
  note: 'Land and sea are from maps that geologists made for every 5 million years (Scotese and Wright 2018). Between two maps, land is carried along with its plate. Only the colours of the last few million years are from satellites. Ice is roughly drawn, and clouds are made up. The light always comes from behind you.',
} as const;
const STRUCK = {
  truth: 'partly',
  note: 'Land and sea are from maps by geologists (Scotese and Wright 2018). The rest is an illustration of what layers of rock from all over the world tell. The splinters took hours to come down and the dust years: all of it is shown far too slow.',
} as const;
const ago = (years: number) => (EARTH_BEGAN - years) * MILLION;

/** How the Earth came to look as it does. */
export const EARTH_CHAPTERS: readonly Chapter[] = [
  { from: 0, title: 'A ball of molten rock', text: 'The Earth has nearly all of its size. Rocks from space keep crashing into it, and that heat melts it. There is no sea, no land and no air that one could breathe.', ...MELTED },
  { from: ago(MOON_CAME + 1.4), title: 'The blow that made the Moon', text: 'A world as large as Mars, called Theia, hits the Earth. All of it melts. What is thrown up goes round it as a glowing disc, and comes together as the Moon: at first more than ten times as near as today.', ...BLOW },
  { from: ago(4478), title: 'Rain for ages', text: 'The rock cools and gets a crust. The air is thick with hot steam. Once it is cool enough, that comes down as rain, and fills the first sea. By 4.4 billion years ago, there was water.', ...MELTED },
  { from: ago(4300), title: 'A world of water', text: 'Sea covers nearly everything. The first small pieces of continents form below it. The oldest rock still to be found is 4 billion years old, and is in Canada.', ...EARLY },
  { from: ago(3480), title: 'Life in the sea', text: 'Tiny living things build mats of slime in shallow water, layer upon layer. These have turned to stone, and are among the oldest traces of life. For most of the time since, all life was this small.', ...EARLY },
  { from: ago(3200), title: 'Land rises, under a green sea', text: 'Continents get so thick that they rise out of the water. They are bare and grey. The sea may have been green, because of all the iron in it.', ...EARLY },
  { from: ago(2655), title: 'An orange sky', text: 'Tiny living things give off so much methane that, again and again, a haze wraps the whole Earth. It looks like Titan, the moon of Saturn, does today.', ...EARLY },
  { from: ago(2460), title: 'Oxygen, and then ice', text: 'Living things that use sunlight fill the air with oxygen. The haze clears, iron rusts, and land turns red. It gets so cold that ice comes near the equator, more than once.', ...EARLY },
  { from: ago(2210), title: 'Pieces come together', text: 'The ice is gone for more than a billion years. Small pieces of land drift about, collide, and grow into real continents.', ...EARLY },
  { from: ago(1800), title: 'Nuna, a land of all lands', text: 'From here on, rocks tell where the continents were. Around 1.6 billion years ago most of them were joined in one, called Nuna. Lithuania is part of one of them, called Baltica.', ...DRIFT },
  { from: ago(1300), title: 'Rodinia', text: 'Nuna breaks up, and its pieces meet again in another way. By 900 million years ago they are one again: Rodinia. Nothing grows on it yet. It is bare rock from coast to coast.', ...DRIFT },
  { from: ago(718.5), title: 'Snowball Earth', text: 'Ice covers land and sea, all the way to the equator, for 57 million years. Volcanoes slowly fill the air with carbon dioxide until it melts. Then it happens once more.', ...DRIFT },
  { from: ago(634.5), title: 'The first animals', text: 'The ice is gone, and there is more oxygen. Soft animals live on the floor of the sea. Here one study ends and another begins. They do not agree on where land was, so it seems to rush.', ...DRIFT },
  { from: ago(539), title: 'The sea fills with animals', text: 'Within some 20 million years, nearly all kinds of animals appear: with shells, legs and eyes. Most land lies in the south, as one large continent called Gondwana.', ...MAPPED },
  { from: ago(470), title: 'Land turns green', text: 'Moss spreads along the shores, and by 385 million years ago there are forests. Animals follow the plants out of the water. Lithuania is south of the equator, and slowly moves north.', ...MAPPED },
  { from: ago(335), title: 'Pangaea', text: 'The continents collide once more, and push up mountains where they meet. One land reaches from pole to pole. In the south, ice covers much of it for tens of millions of years.', ...MAPPED },
  { from: ago(252.3), title: 'The worst of all', text: 'Lava flows over much of Siberia, and gases from it heat the air and sour the sea. More than nine in ten kinds of animals in the sea die out. The first dinosaurs come some 20 million years later.', ...MAPPED },
  { from: ago(195), title: 'The Atlantic opens', text: 'Pangaea tears apart. North America leaves Africa first, and South America follows much later. It is warm, there is no ice at the poles, and dinosaurs live on every continent.', ...MAPPED },
  { from: ago(120), title: 'India on its way', text: 'India has broken away from Africa and Antarctica and heads north, at times faster than any continent today. The sea stands high and floods much of Europe and North America.', ...MAPPED },
  { from: ago(DINOSAURS_ENDED), title: 'A rock from space', text: 'A rock some 10 kilometres wide hits what is now Mexico. Glowing splinters rain down everywhere, and dust hides the Sun for years. Three in four kinds of living things die out. Of the dinosaurs, only birds are left.', ...STRUCK },
  { from: ago(63), title: 'The Himalayas rise', text: 'India runs into Asia about 50 million years ago, and pushes up the highest mountains there are. Mammals take the place of the dinosaurs. It is so warm that palms grow far in the north.', ...MAPPED },
  { from: ago(34.3), title: 'Ice comes back', text: 'Antarctica is alone at the pole, with cold water all around it, and ice covers it. Grass spreads over dry land. Continents are now nearly where they are today.', ...MAPPED },
  { from: ago(2.7), title: 'Ice ages', text: 'Ice comes down from the north and goes again, lately about every 100,000 years. So much water is in it that the sea stands 120 metres lower. Only the last of these are shown one by one.', ...MAPPED },
  { from: ago(0.0117), title: 'Today', text: 'The ice has gone back, and there are people everywhere. The land keeps moving, about as fast as a fingernail grows. Close this to go on from here, down to the street you live in.', ...MAPPED },
];

/** Which chapter an age is in. */
export const chapterAt = (age: number, chapters: readonly Chapter[] = CHAPTERS): number => Math.max(0, chapters.findLastIndex(({ from }) => from <= age * (1 + 1e-9)));
