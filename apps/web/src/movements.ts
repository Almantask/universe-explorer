/** How something small moves by itself. */
export interface Movement {
  /** How much slower that is here than in truth. */
  pace: string;
  /** What moves, why, and how much of it is made up. */
  text: string;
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
