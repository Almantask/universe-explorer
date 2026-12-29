import { DINOSAURS_ENDED, EARTH_BEGAN, FIRST_SOLIDS, MOON_CAME, YEAR } from '@universe/layers';
import type { Truth } from './details';
import { CLEAR, FIRST } from './timeline';

/** What happened in a stretch of time. It lasts until the next one. */
export interface Chapter {
  /** Seconds since its story began. */
  from: number;
  title: string;
  text: string;
  /** What made it happen, as far as anybody knows. */
  why: string;
  /** Seconds to look around in, besides those that it takes to read this. */
  looks?: number;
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
  { from: FIRST, title: 'Too hot for anything', text: 'Quarks, electrons and light fly about, far too hot to hold together. There is no middle and no edge: it was like this everywhere. What came before, nobody knows.', why: 'Everything that can be seen today was squeezed into a tiny space, and squeezing makes things hot. Particles hit each other so hard that whatever they formed was smashed again at once.', ...FOG },
  { from: 2e-5, title: 'Protons and neutrons', text: 'It has cooled enough for quarks to hold together, three by three. That makes protons and neutrons, of which all atoms are built.', why: 'As space grows, everything in it cools. The force between quarks does not get weaker when they move apart, so below some two trillion degrees, none of them can stay single.', ...FOG },
  { from: 10, title: 'The first nuclei', text: 'Protons and neutrons join, mostly to form helium. After twenty minutes it is too cool for that. A quarter of all ordinary matter has been helium ever since.', why: 'Protons push each other away, so only fast ones get close enough to stick. In the first minutes, the light was so hard that it broke every nucleus. After twenty, all were too slow.', ...FOG },
  { from: 1200, title: 'Glowing fog', text: 'Light cannot go far, because it keeps hitting electrons. Sound runs through the fog and leaves ripples, from which everything later grows.', why: 'Gravity pulls matter together, and the light that is trapped in it pushes it apart again. Back and forth it goes, and that is what sound is.', ...FOG },
  { from: CLEAR, title: 'It becomes clear', text: 'Electrons and nuclei have joined to form atoms, and nothing stops the light any more. It still arrives here today, as the oldest light there is.', why: 'At about 2,700 °C, light is no longer strong enough to tear electrons away from their atoms. And past whole atoms it goes nearly without touching them.', ...FOG },
  { from: 3 * MILLION, title: 'The dark ages', text: 'The glow is now too red for eyes, and there are no stars yet. Slowly, matter gathers wherever there was a little more of it.', why: 'The light was stretched along with space, from orange to red, and on to heat that no eye can see. Stars need dense gas, and it takes gravity a hundred million years to gather that.', ...DARK },
  { from: 200 * MILLION, title: 'The first lights', text: 'Gas falls together and lights up as stars. The earliest galaxy found so far shone 280 million years after the Big Bang.', why: 'Gas gets hot when it falls together, and that holds it up. Molecules of hydrogen let the heat out. So it shrinks on, until its middle is hot enough to turn hydrogen into helium.', ...LIGHTS },
  { from: 480 * MILLION, title: 'The gas clears', text: 'Light from the first galaxies tears the atoms between them apart again. Clear bubbles grow around them, until all have joined after about 900 million years.', why: 'The first stars were heavy and very hot, and shone mostly in ultraviolet. That light knocks electrons out of atoms, and gas without whole atoms lets it through.', ...BUBBLES },
  { from: BILLION, title: 'A web takes shape', text: 'Matter flows out of the empty places into threads, and along those into knots. Galaxies light up where it is thickest.', why: 'Where there is more matter, there is more gravity, and that draws in yet more. A lump falls in fastest along its shortest side. So first it becomes a sheet, and then a thread.', ...LIGHTS },
  { from: 2.5 * BILLION, title: 'The busiest time', text: 'Never before or since did so many stars form: about nine times as many each year as today. Black holes in the middle of galaxies feed as well, and flare up as quasars.', why: 'There was more cold gas than there has ever been since, and galaxies often ran into each other. That squeezes gas into stars, and drives it down to the black holes.', ...FLARES },
  { from: 5 * BILLION, title: 'Clusters gather', text: 'Galaxies stream along the threads and fall into clusters. Around us, those of Virgo, Coma and Perseus come together.', why: 'Where threads cross, the most matter is, so all the rest flows there. In between, hardly anything is left, because a place that is a little emptier loses what it has.', ...LIGHTS },
  { from: 7.6 * BILLION, title: 'Space grows faster again', text: 'Until now, gravity slowed the growth of space. From here on it speeds up, and nobody knows why. The web still grows, but more and more slowly.', why: 'Matter gets thinner as space grows, so its pull gets weaker. Something in empty space itself does not get thinner, and pushes. It is called dark energy, but that is only a name.', ...LIGHTS },
  { from: 9.2 * BILLION, title: 'The Sun is born', text: 'In one galaxy among all these, a cloud of gas falls together and becomes the Sun. What is left over becomes the Earth and the other planets.', why: 'Stars that had died before made carbon, oxygen, silicon and iron, and blew them out into the gas. Without those, there would be nothing to build a planet from, or people.', ...LIGHTS },
  { from: 13.5 * BILLION, title: 'Today', text: 'Every galaxy is where it has been measured. Close this to go on from here, down to the street you live in.', why: 'This is what the ripples in the fog have grown into. It will hardly change any more: space now grows faster than gravity can pull new clusters together.', ...LIGHTS },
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
  { from: 200 * MILLION, title: 'Gas gathers', text: 'Matter that nobody can see has drawn together, and gas falls into it from all sides. In the middle, the first stars of what will be our galaxy light up.', why: 'Light does not push matter that nobody can see. So that could gather early, while ordinary gas was still being held apart. Its lumps then drew the gas in.', ...GATHERS },
  { from: 500 * MILLION, title: 'Small galaxies join', text: 'It does not grow alone. Small galaxies nearby fall in one after another, and their stars are scattered all around.', why: 'Small lumps form first, because they need less. Those that come too near to a large one stir up its stars, lose their speed that way, and sink in.', ...GATHERS },
  { from: 800 * MILLION, title: 'A thick disc', text: 'Gas that falls in keeps turning and settles into a disc. It is thick, small and unruly, with new stars in clumps. The oldest stars of our disc are 13 billion years old.', why: 'Gas that falls in hits other gas, and that takes away every motion but the turning that all of it shares. It is thick because so much still falls in, and so many stars blow up.', ...GATHERS },
  { from: 2.1 * BILLION, title: 'The great merger', text: 'A galaxy a quarter as heavy as ours falls in: Gaia-Enceladus. It is torn apart 11 billion years ago. Its gas makes many new stars, and its own stars still fly around us.', why: 'Our galaxy pulls harder at the near side of its guest than at the far side, because gravity gets weaker with distance. This difference tears it apart.', ...GATHERS },
  { from: 3.6 * BILLION, title: 'It calms down', text: 'No other large galaxy has joined since. Gas keeps falling in, farther and farther out, and the disc grows from the inside outwards.', why: 'Space had grown, so most neighbours were too far away by now to fall in. Gas that comes late, and from farther away, has more swing. So it settles farther out.', ...GATHERS },
  { from: 5 * BILLION, title: 'A bar in the middle', text: 'The stars in the middle line up into a long bar, about 8 billion years ago. Around it a thin, calm disc forms, the one that we live in.', why: 'In a calm disc, the paths of many stars are long ovals. Once some of those point the same way, their pull turns others along with them, until there is a bar.', ...TURNS },
  { from: 7.5 * BILLION, title: 'Sagittarius comes by', text: 'A dwarf galaxy dives through the disc, 5.7 billion years ago. More stars form than usual, perhaps because of it. It has come back several times, and loses a trail of stars on its way.', why: 'Whatever dives through the disc draws the gas up and lets it fall back, as a stone does with water. Where the waves squeeze the gas, new stars form.', ...TURNS },
  { from: 9.2 * BILLION, title: 'The Sun is born', text: 'In one of countless clouds, 4.57 billion years ago. Since then, the Sun has gone round the middle of the galaxy about twenty times.', why: 'Perhaps a star blew up nearby and squeezed the cloud. Grains from that time hold traces of fresh ash from a star. After such a push, gravity does the rest.', ...TURNS },
  { from: 11 * BILLION, title: 'Arms come and go', text: 'Arms are where gas is crowded and new, blue stars light up. Stars pass through them. More of them than usual formed 1.9 and 1 billion years ago.', why: 'The inside of the disc goes round in less time than the outside, so any crowd of stars is drawn out into an arm. Its pull slows down what passes, as in a traffic jam.', ...TURNS },
  { from: 12.7 * BILLION, title: 'A new neighbour', text: 'The Large Magellanic Cloud arrives, probably for the first time. It is about a tenth as heavy as our galaxy, and will join it one day.', why: 'The pull of our galaxy has drawn it in, with some smaller ones around it. And it pulls back: our whole galaxy has been shifted a little to one side.', ...TURNS },
  { from: 13.6 * BILLION, title: 'Today', text: 'A disc of some hundred billion stars with a bar and arms. Close this to go on from here, down to the street you live in.', why: 'It keeps its shape because its stars are so far apart that they hardly ever meet. Andromeda is coming closer, and may join it in some billions of years.', ...TURNS },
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
  { from: 0, title: 'A cloud falls together', text: 'A cold, dark cloud of gas and dust in the Milky Way, hundreds of times as wide as the path of Neptune will be. It has become too heavy to hold itself up, and falls in on itself.', why: 'Cold gas hardly pushes back. Once a cloud is heavy enough, its own pull wins, and that gets stronger the smaller it becomes. Perhaps a star that blew up nearby gave the first push.', ...CLOUD },
  { from: 70_000 * YEAR, title: 'A star in the dust', text: 'In the middle, it gets hot: the Sun begins to glow. What falls in keeps turning, ever faster, and spreads into a disc. Two jets of gas shoot out along its axis.', why: 'Squeezed gas gets hot. And whatever draws together turns faster, as skaters do when they pull in their arms. The magnetism in the disc gets wound up, and flings some of it out as jets.', ...CLOUD },
  { from: FIRST_SOLIDS, title: 'The first grains', text: 'Near the young Sun, it is so hot that rock is gas. Where that cools, the first solid grains form. Some have come down to us in meteorites: they are 4,567 million years old.', why: 'This near to the Sun, only what stands the most heat is solid. The grains tell their own age: uranium in them has been turning into lead ever since, at a pace that is known.', ...DISC },
  { from: 500_000 * YEAR, title: 'Dust becomes rock', text: 'Grains stick together to form pebbles, and swarms of those fall together into rocks many kilometres across. Farther out, where it is cold, there is ice as well.', why: 'Small grains cling to each other, like dust under a bed. Larger ones only bounce. But the gas slows them down and sweeps them into crowds, until these are heavy enough to fall together.', ...DISC },
  { from: 1.1 * MILLION, title: 'Jupiter gets ahead', text: 'Within a million years, its core is as heavy as 20 Earths. It clears a gap in the disc, which keeps what is inside apart from what is outside. Meteorites still show that.', why: 'Out there water is ice, so there is much more to build with. And the heavier a core is, the more it catches. So the first one that is large leaves the others behind.', ...DISC },
  { from: 3.6 * MILLION, title: 'The gas is gone', text: 'Jupiter and Saturn have wrapped themselves in thick layers of gas, just in time: after about 4 million years, light and wind from the Sun have blown the rest away.', why: 'The young Sun gives off a lot of ultraviolet light and X-rays. They heat the outside of the disc until it flies off into space, faster than new gas comes in.', ...DISC },
  { from: 8 * MILLION, title: 'The giants move', text: 'The large planets pull at each other until their paths shift. Neptune moves far out and scatters the icy worlds there. It was within the first 100 million years, but nobody knows when.', why: 'As long as there was gas, it kept their paths round and calm. Without it, small pulls add up each time that two giants pass each other, until their paths jump.', ...WORLDS },
  { from: 25 * MILLION, title: 'Worlds collide', text: 'Near the Sun, dozens of small worlds have formed, as large as the Moon or Mars. They cross paths and crash together. Mars got its size early and was left out. The Earth is still growing.', why: 'They had used up all the small rocks around them, and now only had each other. Each time two of them pass, their paths get a little more stretched, until some cross.', ...WORLDS },
  { from: 65 * MILLION, title: 'The Moon', text: 'A world about as large as Mars hits the Earth. From what is thrown up, the Moon forms. That was between 50 and 150 million years after the beginning.', why: 'Theia had nearly the same path as the Earth, so they had to meet one day. What flew up was mostly rock and not iron from the cores. That is why the Moon has so little iron.', ...WORLDS },
  { from: 163 * MILLION, title: 'Oceans', text: 'The Earth has cooled down, and it rains. A tiny crystal from Australia, 4.4 billion years old, seems to have formed where there was water.', why: 'The water was in the rocks that the Earth was made from, above all in those from farther out. Volcanoes let it out as steam, and once the air was cool enough, it fell as rain.', ...WORLDS },
  { from: 300 * MILLION, title: 'A long calm', text: 'What was left over has hit something, or is far away. The planets keep to their paths, and the Sun slowly gets brighter: by almost half until today.', why: 'Whatever crossed the path of a planet has met it by now. The Sun gets brighter because helium gathers in its core, which shrinks, gets hotter, and burns faster.', ...WORLDS },
  { from: 4.45 * BILLION, title: 'Today', text: 'Eight planets, and belts of what was never used. Each planet is where it is right now. Close this to go on from here, down to the street you live in.', why: 'They keep going because there is nothing in space to slow them down. In five billion years the Sun will run out of fuel in its core, swell up, and swallow Mercury and Venus.', ...WORLDS },
];

const MELTED = {
  truth: 'illustration',
  note: 'This is an illustration. When it happened is measured from rocks of the Moon and from meteorites, to within some ten million years. What it looked like is worked out from how rock melts and cools.',
} as const;
const BLOW = {
  truth: 'illustration',
  note: 'This is an illustration. How the two ran into each other is from our own simulation of the likeliest blow, with 45,000 pieces of rock and iron. Its first ten hours are shown, far too slow. The disc and all colours are made up.',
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
const LIVING_SEA = {
  truth: 'illustration',
  note: 'This is an illustration. The animals follow fossils, such as those of the Burgess Shale in Canada. Some lived millions of years apart, and in deeper water than here. Their colours and what they do are made up.',
} as const;
const ASHORE = {
  truth: 'illustration',
  note: 'This is an illustration. The fish follows Tiktaalik from the north of Canada, whose bones show its neck, its elbows and its wrists. Nobody has seen its skin, and what it does here is made up. Others like it may have come out earlier.',
} as const;
const GIANTS = {
  truth: 'illustration',
  note: 'This is an illustration. How large they were and how they were built follows from skeletons, such as that of Brachiosaurus from Colorado. Their skin, their colours and what they do are made up, and so is this valley. Plants like these grew there.',
} as const;
const FIGHT = {
  truth: 'illustration',
  note: 'This is an illustration. Both lived at the same place, and a horn with healed tooth marks shows that one Triceratops survived an attack. This fight is made up, and so are the colours. The flying reptiles follow Quetzalcoatlus from Texas.',
} as const;
const RISING = {
  truth: 'illustration',
  note: 'This is an illustration. A simple simulation folds and breaks the rock, and has rivers and ice wear it down. The layers and the cut are made up, and hundreds of kilometres are squeezed into a few. The mountains around Everest stand about where they do today.',
} as const;
const HEARTH = {
  truth: 'illustration',
  note: 'This is an illustration. The faces follow skulls from Jebel Irhoud in Morocco, found with stone points and traces of fire. Skin, hair, clothes, the place and this evening are made up. Not everyone who studies them counts them as our species.',
} as const;
const STRUCK = {
  truth: 'partly',
  note: 'Land and sea are from maps by geologists (Scotese and Wright 2018). The rest is an illustration of what layers of rock from all over the world tell. The splinters took hours to come down and the dust years: all of it is shown far too slow.',
} as const;
const DUST = {
  truth: 'illustration',
  note: 'This is an illustration. The animal follows Mesodma, of which mostly teeth and jaws are known, so its fur is made up. Glass beads, soot and striped quartz are in the thin layer that is left of that dust, though not so close together.',
} as const;
const ago = (years: number) => (EARTH_BEGAN - years) * MILLION;

/** How the Earth came to look as it does. */
export const EARTH_CHAPTERS: readonly Chapter[] = [
  { from: 0, title: 'A ball of molten rock', text: 'The Earth has nearly all of its size. Rocks from space keep crashing into it, and that heat melts it. There is no sea, no land and no air that one could breathe.', why: 'Each rock that hits turns its speed into heat, and many come in a short time. Inside, atoms that fall apart give off heat too. The Earth cannot shed it as fast as it gets it.', ...MELTED },
  { from: ago(MOON_CAME + 1.4), title: 'The blow that made the Moon', text: 'A world as large as Mars, called Theia, hits the Earth. All of it melts. What is thrown up goes round it as a glowing disc, and comes together as the Moon: at first more than ten times as near as today.', why: 'Both had grown on nearly the same path round the Sun, so one day they had to meet. The hit is from the side, not head on. That is why the disc keeps going round.', ...BLOW },
  { from: ago(4478), title: 'Rain for ages', text: 'The rock cools and gets a crust. The air is thick with hot steam. Once it is cool enough, that comes down as rain, and fills the first sea. By 4.4 billion years ago, there was water.', why: 'The heat had driven water out of the rock as steam, and that holds warmth in like a blanket. But once rain falls, it cools the ground, and that brings more rain.', ...MELTED },
  { from: ago(4300), title: 'A world of water', text: 'Sea covers nearly everything. The first small pieces of continents form below it. The oldest rock still to be found is 4 billion years old, and is in Canada.', why: 'The crust is still thin and heavy, like the floor of the sea today, so it lies low. Lighter rock only forms where crust sinks and melts again, with water in it.', ...EARLY },
  { from: ago(3480), title: 'Life in the sea', text: 'Tiny living things build mats of slime in shallow water, layer upon layer. These have turned to stone, and are among the oldest traces of life. For most of the time since, all life was this small.', why: 'How life began, nobody knows. The mats grow because slime catches grains of sand, and what lives in it has to climb on top to reach the light. So layer comes upon layer.', ...EARLY },
  { from: ago(3200), title: 'Land rises, under a green sea', text: 'Continents get so thick that they rise out of the water. They are bare and grey. The sea may have been green, because of all the iron in it.', why: 'Rock that has melted again and again is lighter, so it floats higher. The iron comes from hot springs in the deep. It stays dissolved because there is no oxygen to make it rust.', ...EARLY },
  { from: ago(2655), title: 'An orange sky', text: 'Tiny living things give off so much methane that, again and again, a haze wraps the whole Earth. It looks like Titan, the moon of Saturn, does today.', why: 'There is no oxygen to use up the methane. High in the air, sunlight breaks it into pieces, and these join into larger ones that drift about as haze.', ...EARLY },
  { from: ago(2460), title: 'Oxygen, and then ice', text: 'Living things that use sunlight fill the air with oxygen. The haze clears, iron rusts, and land turns red. It gets so cold that ice comes near the equator, more than once.', why: 'They split water to get at its hydrogen, and oxygen is what is left over. It uses up the methane, which had kept the Earth warm. That is the likeliest reason why it froze.', ...EARLY },
  { from: ago(2210), title: 'Pieces come together', text: 'The ice is gone for more than a billion years. Small pieces of land drift about, collide, and grow into real continents.', why: 'The Earth is hot inside, and slowly turns over to lose that heat. Old floor of the sea is cold and heavy. It sinks, and draws the land behind it until two pieces meet.', ...EARLY },
  { from: ago(1800), title: 'Nuna, a land of all lands', text: 'From here on, rocks tell where the continents were. Around 1.6 billion years ago most of them were joined in one, called Nuna. Lithuania is part of one of them, called Baltica.', why: 'Land is too light to sink. So once the sea between two pieces has been swallowed, they meet and are welded together. In the end, hardly any sea is left between them.', ...DRIFT },
  { from: ago(1300), title: 'Rodinia', text: 'Nuna breaks up, and its pieces meet again in another way. By 900 million years ago they are one again: Rodinia. Nothing grows on it yet. It is bare rock from coast to coast.', why: 'A land this large lies on the hot rock below like a lid. Heat gathers under it and tears it apart. On the other side of the globe, its pieces run into each other again.', ...DRIFT },
  { from: ago(718.5), title: 'Snowball Earth', text: 'Ice covers land and sea, all the way to the equator, for 57 million years. Volcanoes slowly fill the air with carbon dioxide until it melts. Then it happens once more.', why: 'Rodinia breaks up near the equator, and rain wears the rock down. That takes carbon dioxide out of the air, which had kept it warm. And ice is white, so the more there is, the less the Sun can warm.', ...DRIFT },
  { from: ago(634.5), title: 'The first animals', text: 'The ice is gone, and there is more oxygen. Soft animals live on the floor of the sea. Here one study ends and another begins. They do not agree on where land was, so it seems to rush.', why: 'Glaciers had ground rock to flour, and the melt washed it into the sea. That feeds tiny plants, which give off oxygen, and large bodies need a lot of it. So perhaps it was the ice that made animals possible.', ...DRIFT },
  { from: ago(539), title: 'The sea fills with animals', text: 'Within some 20 million years, nearly all kinds of animals appear. Reefs of sponges grow in shallow seas. Trilobites plough the mud, until Anomalocaris comes: half a metre long, the largest hunter of its time.', why: 'There is enough oxygen now to move fast. And once some animals eat others, it pays to have a shell, legs to run away and eyes to see. Each new trick calls for another.', looks: 24, ...LIVING_SEA },
  { from: ago(470), title: 'Land turns green', text: 'Moss spreads along the shores, and by 385 million years ago there are forests. Millipedes and their kin follow the plants out of the water. Lithuania is south of the equator, and slowly moves north.', why: 'On land there is more light than anywhere, and nobody to share it with. First, plants needed a skin that keeps water in, and fungi that help them get food out of bare stone.', ...MAPPED },
  { from: ago(375.5), title: 'Out of the water', text: 'A fish two metres long pushes itself up on fins that have elbows and wrists. It gulps air and crawls onto the mud. All animals with four legs come from fish like this one, and so do we.', why: 'Warm, shallow water full of rotting plants holds little oxygen, so it pays to breathe air. Fins that can push help between roots. And on land there is food, such as millipedes, and no large hunter yet.', looks: 26, ...ASHORE },
  { from: ago(335), title: 'Pangaea', text: 'The continents collide once more, and push up mountains where they meet. One land reaches from pole to pole. In the south, ice covers much of it for tens of millions of years.', why: 'The seas between the continents have been swallowed one by one. And forests that turn into coal take carbon dioxide out of the air. That makes it cold enough for ice.', ...MAPPED },
  { from: ago(252.3), title: 'The worst of all', text: 'Lava flows over much of Siberia, and gases from it heat the air and sour the sea. More than nine in ten kinds of animals in the sea die out. The first dinosaurs come some 20 million years later.', why: 'The lava burns its way through coal and salt, and that gives off huge amounts of carbon dioxide. Warm water holds less oxygen, so most animals in the sea suffocate.', ...MAPPED },
  { from: ago(195), title: 'The Atlantic opens', text: 'Pangaea tears apart. North America leaves Africa first, and South America follows much later. It is warm, there is no ice at the poles, and dinosaurs live on every continent.', why: 'Hot rock rises below Pangaea and stretches it until it cracks. Lava fills the crack, sets, and cracks again. So new floor of the sea grows, by some two centimetres a year to this day.', ...MAPPED },
  { from: ago(150.5), title: 'Giants', text: 'The largest animals that ever walked, as heavy as six elephants or more. Herds of long-necks wander over river plains full of ferns, and strip trees that nobody else can reach.', why: 'Hollow bones make them light for their size. They lay eggs instead of carrying heavy young. And they do not chew: they swallow, and their huge bellies do the work. So nothing keeps them from growing.', looks: 18, ...GIANTS },
  { from: ago(120), title: 'India on its way', text: 'India has broken away from Africa and Antarctica and heads north, at times faster than any continent today. The sea stands high and floods much of Europe and North America.', why: 'The floor of the sea ahead of India sinks below Asia, and draws India along. And where new floor grows fast, it is hot and stands high. That lifts the water onto the land.', ...MAPPED },
  { from: ago(68.2), title: 'The last great hunter', text: 'Tyrannosaurus is as long as a bus and bites through bone. Triceratops meets it with horns a metre long. Flying reptiles as tall as giraffes take off: they are cousins of the dinosaurs, not dinosaurs themselves.', why: 'A larger hunter can bring down larger prey, and larger prey is safer. So both grew, one its jaws and the other its horns. Tooth marks on a horn that healed again show that some got away.', looks: 30, ...FIGHT },
  { from: ago(DINOSAURS_ENDED), title: 'A rock from space', text: 'A rock some 10 kilometres wide hits what is now Mexico. Glowing splinters rain down everywhere, and dust hides the Sun for years. Three in four kinds of living things die out. Of the dinosaurs, only birds are left.', why: 'It hits rock that is full of sulphur, and that rises as a haze. With soot and dust it shuts out the sunlight. So it gets dark and cold on the other side of the Earth as well.', ...STRUCK },
  { from: ago(66), title: 'Under the dust', text: 'Ash covers a burnt forest, and for months hardly any light gets through. The dust holds beads of glass, soot, and quartz with stripes that only such a blow makes. A furry animal as small as a mouse finds a seed.', why: 'Without light plants die, then whoever eats them, then the hunters. Whoever is small, hides in burrows and eats seeds and insects gets through. Ferns come back first: their spores wait in the ground.', looks: 32, ...DUST },
  { from: ago(63), title: 'India meets Asia', text: 'India runs into Asia. The warm sea between them gets ever narrower. Its floor, kilometres of mud and shells that have turned to stone, is pushed into folds. Elsewhere, mammals take the place of the dinosaurs.', why: 'India is too light to sink below Asia, as the floor of the sea did. It keeps pushing, so the rock in between has nowhere to go but up. It folds like a rug that is pushed against a wall.', looks: 28, ...RISING },
  { from: ago(34.3), title: 'Ice comes back', text: 'Antarctica is alone at the pole, with cold water all around it, and ice covers it. Grass spreads over dry land. Continents are now nearly where they are today.', why: 'There is less carbon dioxide in the air, partly because fresh mountains wear down and bind it. And with cold water going round and round Antarctica, warmth hardly gets there.', ...MAPPED },
  { from: ago(24), title: 'The Himalayas rise', text: 'Sheets of rock kilometres thick slide over each other and pile up. Rivers cut into what rises, slopes come down, and snow stays on the peaks. The top of Mount Everest was once the floor of a sea.', why: 'India still pushes, and the land has become so thick that it floats high, like an iceberg. What rivers and ice carry off makes it lighter, so it rises further, by some millimetres a year to this day.', looks: 32, ...RISING },
  { from: ago(2.7), title: 'Ice ages', text: 'Ice comes down from the north and goes again, dozens of times: at first about every 40,000 years, and later about every 100,000. Only the last of these are shown one by one.', why: 'The path and the tilt of the Earth change slowly. When summers in the north are weak, snow stays until the next winter. Being white, it throws sunlight back, and it gets colder still.', ...MAPPED },
  { from: ago(0.3005), title: 'People like us', text: 'In Africa live people whose faces are much like ours. They make fire, strike sharp points from stone, and hunt gazelles. The oldest bones of them that are known lie in Morocco: some 300,000 years old.', why: 'Whoever plans together, shares food and teaches children gets through droughts that others do not. Cooked food feeds a large brain. Where it began, nobody knows: perhaps in many parts of Africa at once.', looks: 28, ...HEARTH },
  { from: ago(0.115), title: 'The last ice age', text: 'Ice up to three kilometres thick covers Canada, the north of Europe and most of Lithuania. The sea stands 120 metres lower, so people can walk from Asia to America. By now, our kind lives on nearly every continent.', why: 'Water from the sea falls as snow, and each summer melts a little less than the winter brought. So ice piles up for tens of thousands of years, and its own weight pushes it ever farther south.', ...MAPPED },
  { from: ago(0.0117), title: 'Today', text: 'The ice has gone back, and there are people everywhere. The land keeps moving, about as fast as a fingernail grows. Close this to go on from here, down to the street you live in.', why: 'Summers in the north got stronger, and that melted the ice. It has been warm and steady for 11,700 years since: time enough to farm, to build cities, and to find out all of this.', ...MAPPED },
];

/** Which chapter an age is in. */
export const chapterAt = (age: number, chapters: readonly Chapter[] = CHAPTERS): number => Math.max(0, chapters.findLastIndex(({ from }) => from <= age * (1 + 1e-9)));
