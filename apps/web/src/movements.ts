import type { SourceKey } from './credits';

/** How something small moves by itself. */
export interface Movement {
  /** How much slower that is here than in truth. */
  pace: string;
  /** What moves, why, and how much of it is made up. */
  text: string;
  /** Who measured how far and how fast it moves, if that is not who made the picture. */
  sources?: SourceKey[];
}

/*
 * How fast things are shown follows from how fast they really move: atoms tremble a few trillion times a second, water spreads
 * with 2e-9 square metres in a second, haemoglobin in a red cell with 1.5e-11 and ribosomes in a bacterium with 4e-14. Pieces of
 * DNA in a nucleus go 50 nanometres in 30 milliseconds, and nucleons up to a quarter as fast as light. The wave of an electron
 * swings as often as its energy divided by Planck's constant says, and a pair of electrons lasts for less than 10^-21 seconds.
 */
export const TREMBLES: Movement = {
  pace: 'Ten trillion times slower',
  text: 'Atoms are never still. The warmth of an ordinary day makes them tremble, trillions of times a second. They do not do so each on its own: waves run through the crystal, as sound does, and carry whole rows of atoms along. How far they go was measured. A computer worked out the waves, as if springs joined the atoms. The atom in the middle only seems to rest because you go along with it.',
};
export const FREES: Movement = {
  pace: 'Ten trillion times slower',
  text: 'Light has knocked an electron loose where it flashes. Nobody can say which way the electron flies off, only how far it can have got: that is the ring, which grows by about 230 kilometres a second in truth. The gap that it leaves behind wanders off too. A panel turns that into current. In a piece of silicon as small as this, light does so about a thousand times a second. At this pace you would wait for centuries, so here it happens every few seconds. The atoms tremble all the while, and waves run through the crystal, as sound does.',
};
export const GLASS_TREMBLES: Movement = {
  pace: 'Ten trillion times slower',
  text: 'Glass is not a slow liquid. Its atoms tremble around their places like those of a crystal, trillions of times a second, but they do not wander off. How far they go is taken from quartz, and a computer worked out how they pull each other along. The atom in the middle only seems to rest because you go along with it.',
};
export const BENDS: Movement = {
  pace: 'A few trillion times slower',
  text: 'Large molecules are soft. Water, most of which is left out here, bumps into them all the time, so they bend and tremble trillions of times a second. Loose ends flap about, while what is packed tightly inside hardly moves. How much an atom can move follows from how many others are close to it. Which way it goes is made up. The atom in the middle only seems to rest because you go along with it.',
};
export const HOPS: Movement = {
  pace: 'A few trillion times slower',
  text: 'The flash that hops from one green ring to the next is the energy of light. A ring of chlorophyll catches it and hands it on within a few trillionths of a second, until it gets to where water is split. The closer two rings are, the sooner it hops. Which way it takes is chance, here as in truth. But even in full sun one ring catches light only about ten times a second. At this pace you would wait for centuries, so here it comes every few seconds. The molecule itself bends and trembles, because water keeps bumping into it.',
};
export const TUMBLES: Movement = {
  pace: 'About a trillion times slower',
  text: 'Water molecules never rest, not even in a still barrel. They turn, bump into each other and find new neighbours every few trillionths of a second. The dotted lines are hydrogen bonds: a hydrogen atom of one molecule clings to the oxygen of another. They keep breaking and forming, and that is what makes water a liquid. A computer worked out where the molecules go from the forces between them. The one in the middle only seems to stay because you go along with it.',
};
export const PUSHES: Movement = {
  pace: 'About a trillion times slower',
  text: 'Water keeps bumping into the pigment and pushes it around. That is how colour and sugar spread in a liquid that nobody stirs. The dotted lines show where hydrogen of one molecule clings to another, each time for about a trillionth of a second. A computer worked out where the water goes from the forces between its molecules. The pigment was held in place, so that you can look at it.',
};
export const JOSTLES: Movement = {
  pace: 'Real speed',
  text: 'The plaster soaks up the drop, and so the cells drift along, a little faster higher up. They turn over, bump into each other, and flutter, because their skin is so soft. How fast they drift is made up. In your larger blood vessels they rush past, thousands of times their own width in a second.',
};
export const FLICKERS: Movement = {
  pace: 'Real speed',
  text: 'The skin of a red cell is so soft that it flickers, up to thirty times a second, by less than a ten-thousandth of a millimetre. Warmth is enough for that. How it ripples here is made up.',
};
export const CROWDS: Movement = {
  pace: 'Ten million times slower',
  text: 'Haemoglobin is packed so tightly that its molecules keep bumping into each other, pushed around by the water between them. In truth each of them moves by half its width in about a ten-millionth of a second. The ways they take here are made up.',
};
export const CRAWLS: Movement = {
  pace: 'Real speed',
  text: 'White cells crawl on their own to wherever they are needed, about a hundredth of a millimetre in a minute. That is too slow to see here, but its folds keep rippling. The red cells cannot crawl. They drift past, because the plaster soaks up the drop, at a speed that is made up.',
};
export const LIVES: Movement = {
  pace: 'Real speed',
  text: 'Nothing lies still in a living cell. Its parts jiggle, some are pulled along by tiny motors, and its skin ripples. The cell in the scan was no longer alive, so how it moves here is made up, about as far as in a living one.',
};
export const SQUIRMS: Movement = {
  pace: 'Real speed',
  text: 'In a living nucleus the DNA keeps squirming. A piece of it moves by about 50 millionths of a millimetre in three hundredths of a second, but it hangs on a long string and never gets far. Which way it goes here is made up.',
};
export const TUGS: Movement = {
  pace: 'Many thousands of times slower',
  text: 'Water bumps into each bead from all sides, and its neighbours on the string tug at it. In truth this is far too fast to see. How far they go is about right, and the ways they take are made up.',
};
export const DRIFTS: Movement = {
  pace: 'Real speed',
  text: 'In a living leaf the green bodies drift and jiggle in the fluid that streams around in the cell. In strong light they slowly move aside, so as not to be damaged. The walls of the cell stand still. How the green bodies move here is made up.',
};
export const STREAMS: Movement = {
  pace: 'Real speed',
  text: 'In this living cell everything is carried around by a stream, about twice the width of a hair in a minute. The large green bodies are chloroplasts, and the small ones are mitochondria, which release energy, and bubbles of fat. Tiny motors pull them along threads that are too thin to see here. In many leaves it is slower. The ways they take are made up, and the cell of the scan stands still.',
};
export const STUCK: Movement = {
  pace: 'Many thousands of times slower',
  text: 'The membrane is a film of fat, as soft as oil, and warmth makes everything in it tremble. But proteins fill about three quarters of it, so these large ones hardly get anywhere. They are stuck as if in a crowded lift. The small ones slip through between them. How they move here is made up.',
};
export const PUSHED_ABOUT: Movement = {
  pace: 'A thousand times slower',
  text: 'What is this small never rests. Molecules of water bump into it from all sides, never quite evenly, and so it is pushed around. In truth each of these goes by its own width in less than a thousandth of a second. A virus cannot swim either: it meets a bacterium only by chance. The ways they take here are made up.',
};
export const PUSHES_DROPLETS: Movement = {
  pace: 'A thousand times slower',
  text: 'The droplets are so small that the water around them keeps pushing them about. In truth each of them goes by its own width in less than a thousandth of a second. The ways they take here are made up.',
};
export const RUNS: Movement = {
  pace: 'Real speed',
  text: 'Wherever there is a film of water in the soil, bacteria swim. They run straight ahead for about a second, tumble, and run on in another direction. In that way they find food without knowing where it is. Others hold on and only tremble, because molecules of water keep bumping into them.',
};
export const JIGGLES: Movement = {
  pace: 'A thousand times slower',
  text: 'In a living bacterium everything bumps into everything else, and so the ribosomes jiggle. In truth one of them takes about a thousandth of a second to move by half its width. The ways they take here are made up.',
};
export const SWIMS: Movement = {
  pace: 'Real speed',
  text: 'The algae pull themselves along with two tails, about ten times their own length in a second, and wind their way like a screw. The tails beat about fifty times a second, here only two or three times, so that you can see how. The hairs of the ciliate beat in waves, also slowed down. Diatoms glide along a slit in their glass. Half of the bacteria swim and turn at random, and the others only drift. The alga of the scan stays, so that you can zoom in. The net of light comes from ripples on top of the drop.',
};
export const TREMBLES_IN_WATER: Movement = {
  pace: 'Real speed',
  text: 'The alga was frozen for the scan, so it keeps still. The bacteria beside it are drawn in. Even those that do not swim tremble and turn, because molecules of water keep bumping into them. Albert Einstein explained this in 1905, and it convinced the last doubters that atoms exist.',
};
/*
 * What went on in the things that were scanned while they were alive or in use. Whoever measured how far and how fast is in the credits.
 */
export const BEATS: Movement = {
  pace: 'Real speed',
  text: 'A heart at rest beats about once a second. Each time its pumping chambers get about a fifth shorter: the valves come down towards the tip, and go up again. What lies above them stretches, so that the whole heart hardly gets smaller. That was measured in healthy people. This heart no longer beats. Its scan is a still picture, and is only bent here. In truth the chambers also twist and get narrower, which is left out.',
  sources: ['heartStrain', 'heartVolume'],
};
export const PULLS: Movement = {
  pace: 'Real speed',
  text: 'With each beat the muscle gets about a tenth shorter along its fibres, and thicker across. That is how far the stripes in its cells move together, as seen in the beating heart of a mouse. A mouse has about ten beats for each one of ours, and here it beats as slowly as you do. The scan is a still picture. It is only pulled together here, the same everywhere, which is made up. The middle only seems to rest because you go along with it.',
  sources: ['heartStripes'],
};
export const SLIDES: Movement = {
  pace: 'Ten times slower',
  text: 'When a muscle gets shorter, its threads do not. With each beat the thin ones slide in between the thick ones, by about 0.1 thousandths of a millimetre, and out again. Tiny arms on the thick threads pull them along. How far they slide was measured in the beating heart of a mouse. The threads are drawn in, and their arms are too small and too fast to show. The thick ones only seem to rest because you go along with them.',
  sources: ['heartStripes'],
};
export const INHALES: Movement = {
  pace: 'Real speed',
  text: 'At rest we breathe about fifteen times a minute, half a litre each time. Two and a half litres are in the lungs already, so with each breath they get about a sixteenth wider, and every air sac in them does too. This lung no longer breathes. Its scan is a still picture, and is only stretched here. That it widens the same everywhere is made up: in truth the part near the belly moves most.',
  sources: ['breathing'],
};
export const SWEEPS: Movement = {
  pace: 'Ten times slower',
  text: 'Cilia beat about ten times a second: quickly one way, and slowly back. Each is a little later than the one beside it, so waves run along the fringe, about a tenth of a millimetre from crest to crest. That carries a film of slime out of the lung, and with it the dust and germs that stick to it. These cilia no longer beat. The scan is a still picture, and is only bent here. How far they swing, and which way the waves run, is made up.',
  sources: ['ciliaBeat', 'ciliaWaves'],
};
export const SLIPS: Movement = {
  pace: 'Ten times slower',
  text: 'The tubes in a cilium never get longer or shorter. Motors between them make them slip along each other, and that is what bends it. The further apart two of them are, the further they slip. That was found in 1968, by looking at the tips of bent cilia. The scan is a still picture. Only its bands are moved here, as far as if the tail bent by twenty degrees each way. The middle only seems to rest because you go along with it.',
  sources: ['tubesSlide'],
};
export const THROBS: Movement = {
  pace: 'Real speed',
  text: 'With each heartbeat blood rushes into the brain, and all of it moves a little: by one to eighteen hundredths of a millimetre, as scans of living people show. The skull leaves no room, so what lies deep inside is pressed together around its hollows, and clear fluid flows out of them. Here it moves twenty times as far as in truth, so that you can see it. This brain is no longer alive. Its scan is a still picture, and is only bent here.',
  sources: ['brainPulse', 'brainFunnel'],
};
export const PULSES: Movement = {
  pace: 'Real speed',
  text: 'The pale ring in the middle is a blood vessel. With each heartbeat a wave of pressure runs along the arteries, and they get wider and narrower again. A large one in the brain widens by about one part in eighty, as scans of living people show. Here it is twenty times as much, so that you can see it. The scan is a still picture, and is only stretched here. That this vessel is an artery is a guess.',
  sources: ['arteryPulse'],
};
export const SENDS: Movement = {
  pace: 'Real speed',
  text: 'Nerve cells send signals to each other. In our grey matter each does so about once a second on average while we are awake and rest. Here a cell lights up each time. In truth nothing lights up: a signal is a jolt of electricity, over in about a thousandth of a second. Here it lasts longer, so that you can see it. The scan is a still picture of a brain that no longer thinks. Which cells send signals, and when, is made up.',
  sources: ['nerveSignals'],
};
export const CARRIES: Movement = {
  pace: 'A thousand times slower',
  text: 'A branch lights up when a signal runs along it. At any one place a signal lasts for about a thousandth of a second, and it fills a far longer piece of the branch than you see here, so all of that lights up at once. At this pace you would wait for a quarter of an hour, so here signals come every few seconds. In truth nothing lights up: the voltage across the skin of the branch turns around. Which branches carry a signal, and when, is made up. The scan is a still picture.',
  sources: ['nerveSignals'],
};
export const RELEASES: Movement = {
  pace: 'Five thousand times slower',
  text: 'When a signal arrives, a bubble opens at the edge of the gap and lets its messengers out, about eight thousand molecules. Each dot stands for almost two hundred of them. They spread by chance, reach the other side at once, and are gone again after about a thousandth of a second. A receptor that catches them opens. The golden bubbles and the dots are drawn in, and their ways are made up. In truth it would take far longer until the next bubble opens. The scan is a still picture.',
  sources: ['messengers', 'bubbleContent', 'messengerSpread'],
};
export const RUNS_THROUGH: Movement = {
  pace: 'Forty times slower',
  text: 'While a kidney is alive, blood keeps running through the loops of each filter. The red cells are wider than many of these vessels, so they go one behind the other, and fold up like parachutes. In the finest vessels of a rat they were seen to go 0.8 millimetres in a second. They are drawn in, only in the filter in the middle, and follow the pale loops of the scan, which is a still picture. Where a loop leaves the cut, they go down into it.',
  sources: ['capillaries'],
};
export const SQUEEZES: Movement = {
  pace: 'A hundred times slower',
  text: 'A red blood cell is wider than this vessel, so it folds up like a parachute to get through. In the finest vessels of a rat they were seen to go 0.8 millimetres in a second. On the way some of the water in the blood is pressed out through the wall, into the pale space around the vessel. The cells are drawn in. The scan is a still picture of a kidney that no longer works.',
  sources: ['capillaries'],
};
export const FILTERS: Movement = {
  pace: 'Ten times slower',
  text: 'The blood presses water out through the wall, drawn here as blue drops, and with it salt, sugar and waste. It goes a few thousandths of a millimetre in a second. That follows from the 180 litres that our kidneys filter each day, and from about how large all their filters are together. The golden bodies are proteins of the blood. The mat holds them back, so they stay in the vessel. Nearly all of the water is taken back later on. The ways they take are made up, and the scan is a still picture.',
  sources: ['kidneyFlow'],
};
export const OPENS: Movement = {
  pace: 'Four hundred times faster',
  text: 'A leaf breathes through its pores. In light they open, halfway within about twenty minutes, and in the dark they close, four times as fast. The two cells around each slit do that: they fill up with water, bend, and so pull it open. How fast this goes was measured in thale cress, a small weed. That it is light and dark every hour and a half here is made up, and so is where the pores are.',
  sources: ['poreSpeed'],
};
export const STORES: Movement = {
  pace: 'Seven thousand times faster',
  text: 'By day a leaf makes more sugar than it needs, and stores some of it as starch. At night it lives on that. It uses it up evenly, just so fast that it lasts until morning, when only about a twentieth is left. That was measured in thale cress, a small weed. Here a day and a night take twelve seconds. The scan is a still picture, and is only pulled in and out. From which side the starch shrinks is made up.',
  sources: ['starchClock'],
};
export const WEAVES: Movement = {
  pace: 'Twenty times faster',
  text: 'Tiny machines in the skin of a living cell make its wall. They run along the skin, and each leaves a thread of cellulose behind, about 0.3 thousandths of a millimetre in a minute. They were seen at work in thale cress, a small weed. Both the machines, in orange, and their threads are drawn in, and the threads are thicker here than in truth. The scan is a still picture of a cell that is no longer alive.',
  sources: ['celluloseSpeed'],
};
export const ROTS: Movement = {
  pace: 'Fifty thousand times faster',
  text: 'Rot spreads through an apple. Blue mould, which spoils many apples in stores, gets up to nine millimetres further in a day where it is warm, and that is how fast the brown edge moves here. In a cold store it is far slower. The scan shows one moment. From there on the rot is drawn in, and how uneven its edge is, is made up. That blue mould spoiled this apple is a guess. After a few seconds it starts anew.',
  sources: ['mouldSpeed'],
};
export const GROWS: Movement = {
  pace: 'A hundred times faster',
  text: 'Mould grows only at the tips of its threads. Those of a close relative of blue mould get longer by about a thirteenth of a millimetre in an hour where it is warm. The pale threads that grow here are drawn in, and where they go is made up. After a while they start anew. The mould of the scan keeps still, because the picture was taken after it had died.',
  sources: ['threadSpeed'],
};
export const SPINS: Movement = {
  pace: 'Ten times faster',
  text: 'These bacteria spin ribbons of cellulose, each about two thousandths of a millimetre longer every minute. The ribbon gets caught among the others, and so it pushes the bacterium along. The bright ribbons that grow here are drawn in, and where they go is made up. After a while they start anew. The bacteria of the scan keep still, because they are frozen.',
  sources: ['ribbonSpeed'],
};
export const SOAKS: Movement = {
  pace: 'Seventeen thousand times faster',
  text: 'After heavy rain all gaps in the soil are full of water, drawn in blue here. The wide ones run empty first, within hours, and air comes in. After a day or two only the narrow ones still hold water, because it clings to their walls, and roots drink from those. That is how it was measured in fields. Which gap empties when follows here from how wide it looks in the scan, which is a still picture. Then it rains again.',
  sources: ['soilWater'],
};
export const SHINES: Movement = {
  pace: 'Four trillion times slower',
  text: 'Light falls on the cell. Where it hits silicon, about two thirds of it go in, and one third bounces off. On a flat surface that would be lost. The sloping sides throw it against the next pyramid, and there most of the rest goes in as well. Light crosses this whole view in about a trillionth of a second. Each streak stands for a packet of light. In truth nobody could see them, and there are far more. Where they fall is made up.',
  sources: ['cellTexture'],
};
export const STRAYS: Movement = {
  pace: 'Ten billion times slower',
  text: 'Each flash is light that knocks an electron loose. The electron (blue) and the gap that it leaves behind (orange) stray off, pushed around by the heat, and the electron is faster. Within some millionths of a second they get a tenth of a millimetre or more, until they reach the side where the current is drawn off. At this pace you would wait for a day, so here they vanish after a few seconds. The dots are far larger than what they stand for, and the ways they take are made up.',
  sources: ['cellDiffusion'],
};

export const CHANCES: Movement = {
  pace: '10¹⁶ times slower',
  text: 'An electron does not fly around the nucleus as a planet does around the Sun. It is a wave that swings on the spot, like a string of a guitar. Where its cloud is thicker, the electron is found more often, and each dot is one such place. Crests are orange and troughs are blue, and they keep swapping places. Those close to the nucleus swing so fast that they are only a blur, even at this pace. One wave after the other stands out here, only so that you can see its shape.',
};
export const RUSHES: Movement = {
  pace: '10²³ times slower',
  text: 'Protons and neutrons never keep still. They rush about at up to a quarter of the speed of light. A second here stands for a time so short that light would not even get across the nucleus in it. They pull at each other, but push each other away once they get too close. Now and then a proton and a neutron swap a tiny particle, a pion, and each turns into the other. All of that was measured. The ways they take here are made up.',
};
export const RACES: Movement = {
  pace: '10²⁴ times slower',
  text: 'Quarks race around at almost the speed of light. The string of gluons between them pulls with the weight of over ten tonnes, however long it gets, so none of them gets away. Red, green and blue stand for what physicists call colour, a kind of charge. It has nothing to do with light, though all three together make white as well. Each gluon that crosses over swaps two of them. Pairs of quarks keep forming and vanishing, and the closer you look, the more there are. Experiments and computers agree on all of that. What it looks like here is only a way to picture it.',
};
export const SPROUTS: Movement = {
  pace: 'Over 10²¹ times slower',
  text: 'Empty space is never quite empty. Around an electron, pairs keep forming and vanish at once: another electron (blue) and its opposite, a positron (orange). The electron pulls the positrons a little closer, and they hide some of its charge. That was measured: the closer something gets to an electron, the stronger its charge seems. There are such pairs at every step of the way in, and the smaller they are, the sooner they vanish. What they look like here is made up.',
};
