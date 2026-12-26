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
