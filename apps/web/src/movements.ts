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
 * DNA in a nucleus go 50 nanometres in 30 milliseconds, and nucleons up to a quarter as fast as light.
 */
export const TREMBLES: Movement = {
  pace: 'Ten trillion times slower',
  text: 'Atoms are never still. The warmth of an ordinary day makes each of them tremble around its place, trillions of times a second. How far they go was measured, and which way is made up. The atom in the middle only seems to rest because you go along with it.',
};
export const GLASS_TREMBLES: Movement = {
  pace: 'Ten trillion times slower',
  text: 'Glass is not a slow liquid. Its atoms tremble around their places like those of a crystal, trillions of times a second, but they do not wander off. How far they go is taken from quartz. The atom in the middle only seems to rest because you go along with it.',
};
export const BENDS: Movement = {
  pace: 'A few trillion times slower',
  text: 'Large molecules are soft. Water, most of which is left out here, bumps into them all the time, so they bend and tremble trillions of times a second. Their atoms go as far as is usual in such molecules, and which way is made up. The atom in the middle only seems to rest because you go along with it.',
};
export const TUMBLES: Movement = {
  pace: 'About a trillion times slower',
  text: 'Water molecules never rest, not even in a still barrel. They turn, bump into each other and find new neighbours every few trillionths of a second. A computer worked out where they go from the forces between them. The molecule in the middle only seems to stay because you go along with it.',
};
export const PUSHES: Movement = {
  pace: 'About a trillion times slower',
  text: 'Water keeps bumping into the pigment and pushes it around. That is how colour and sugar spread in a liquid that nobody stirs. A computer worked out where the water goes from the forces between its molecules. The pigment was held in place, so that you can look at it.',
};
export const JOSTLES: Movement = {
  pace: 'Real speed',
  text: 'This drop lies still, but its cells do not quite. Molecules of water keep bumping into them from all sides, so they tremble a little. In your blood vessels they would rush past, many times their own width in a second.',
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
  text: 'White cells crawl on their own to wherever they are needed, about a hundredth of a millimetre in a minute. That is too slow to see here. What you see is how molecules of water keep bumping into all the cells, so that they tremble a little.',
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
export const JIGGLES: Movement = {
  pace: 'A thousand times slower',
  text: 'In a living bacterium everything bumps into everything else, and so the ribosomes jiggle. In truth one of them takes about a thousandth of a second to move by half its width. The ways they take here are made up.',
};
export const SWIMS: Movement = {
  pace: 'Real speed',
  text: 'This alga swims with two thin tails at its front. They beat about fifty times a second, so all you see is a blur. It gets on by about ten times its own length in a second, and winds its way like a screw. Some of the bacteria swim too, and others only drift. The alga of the scan stays, so that you can zoom in.',
};
export const TREMBLES_IN_WATER: Movement = {
  pace: 'Real speed',
  text: 'The alga was frozen for the scan, so it keeps still. The bacteria beside it are drawn in. Even those that do not swim tremble and turn, because molecules of water keep bumping into them. Albert Einstein explained this in 1905, and it convinced the last doubters that atoms exist.',
};
export const CHANCES: Movement = {
  pace: 'Chances, not paths',
  text: 'An electron does not fly around the nucleus as a planet does around the Sun. Each dot is a place where one could be found at that moment, and the next look finds it somewhere else. As long as nothing disturbs the atom, the cloud as a whole keeps its shape.',
};
export const RUSHES: Movement = {
  pace: '10²³ times slower',
  text: 'Protons and neutrons never keep still. They rush about at up to a quarter of the speed of light. A second here stands for a time so short that light would not even get across the nucleus in it. How they move here is made up.',
};
export const RACES: Movement = {
  pace: '10²⁴ times slower',
  text: 'Quarks race around at almost the speed of light. Gluons hold them together and ripple all the time, and pairs of quarks keep forming and vanishing. Experiments have measured that all of this is there. What it looks like here is only a way to picture it.',
};
