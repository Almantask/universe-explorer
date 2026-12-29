import type { Shot } from './shots';

/*
 * Where the view goes at each step of each history, by the title of the step. The first shot of a step is reached
 * when the step begins, so that nobody misses what happens then.
 */

type StoryName = 'universe' | 'galaxy' | 'system' | 'earth';

export const SHOTS: Readonly<Record<StoryName, Readonly<Record<string, readonly Shot[]>>>> = {
  universe: {
    'Too hot for anything': [{ of: 'middle', from: [-64, 24], log: 25.1, turn: 12 }],
    'Protons and neutrons': [{ of: 'middle', from: [-52, 20], log: 25.1, turn: 12 }],
    'The first nuclei': [{ of: 'middle', from: [-40, 16], log: 25.1, turn: 12 }],
    'Glowing fog': [{ of: 'middle', from: [-28, 12], log: 25.1, turn: 12 }],
    'It becomes clear': [{ of: 'middle', from: [-16, 14], log: 25.05, turn: 14 }],
    'The dark ages': [{ of: 'middle', from: [-2, 18], log: 25.0, turn: 16, closer: 0.2 }],
    'The first lights': [{ of: 'middle', from: [14, 24], log: 24.2, turn: 16 }],
    'The gas clears': [{ of: 'middle', from: [30, 24], log: 24.9, turn: 20 }],
    'A web takes shape': [{ of: 'middle', from: [50, 20], log: 24.7, turn: 24, closer: 0.2 }],
    'The busiest time': [{ of: 'middle', from: [74, 18], log: 24.4, turn: 24 }],
    'Clusters gather': [{ of: 'Virgo Cluster', from: [100, 14], log: 24.0, turn: 16 }, { at: 0.55, of: 'Perseus Cluster', from: [140, 16], log: 24.2, turn: 16 }],
    'Space grows faster again': [{ of: 'middle', from: [170, 24], log: 25.0, turn: 20 }],
    'The Sun is born': [{ of: 'middle', from: [190, 26], log: 24.0, turn: 50, closer: 0.4 }],
    Today: [{ of: 'middle', from: [-64.2, 24.1], log: 25.1 }],
  },
  galaxy: {
    'Gas gathers': [{ of: 'middle', from: [-140, 20], log: 21.95, turn: 24, closer: 0.15 }],
    'Small galaxies join': [{ of: 'middle', from: [-116, 24], log: 21.5, turn: 20 }],
    'A thick disc': [{ of: 'middle', from: [-96, 9], log: 21.0, turn: 24 }],
    'The great merger': [{ of: 'Gaia-Enceladus', from: [-60, 18], log: 21.2, turn: 20 }, { at: 0.5, of: 'middle', from: [-20, 30], log: 21.2, turn: 20 }],
    'It calms down': [{ of: 'middle', from: [4, 40], log: 21.1, turn: 20 }],
    'A bar in the middle': [{ of: 'middle', from: [30, 66], log: 20.9, turn: 24 }],
    'Sagittarius comes by': [{ of: 'middle', from: [58, 10], log: 21.25, turn: 22, closer: 0.05 }],
    'The Sun is born': [{ of: 'Sun', from: [84, 20], log: 20.45, turn: 24 }],
    'Arms come and go': [{ of: 'middle', from: [110, 50], log: 21.05, turn: 30 }],
    'A new neighbour': [{ of: 'Large Magellanic Cloud', from: [150, 6], log: 20.95, turn: 14 }, { at: 0.5, of: 'middle', from: [178, 6], log: 21.4, turn: 24 }],
    Today: [{ of: 'middle', from: [-140.2, 41.9], log: 21.2 }],
  },
  system: {
    'A cloud falls together': [{ of: 'middle', from: [-67, 27], log: 15.5, turn: 14, closer: 0.5 }],
    'A star in the dust': [{ of: 'middle', from: [-50, 5], log: 13.95, turn: 16, closer: 0.35 }],
    'The first grains': [{ of: 'middle', from: [-34, 9], log: 12.4, turn: 20 }],
    'Dust becomes rock': [{ of: 'middle', from: [-14, 13], log: 12.75, turn: 20 }],
    'Jupiter gets ahead': [{ of: 'Jupiter', from: [6, 18], log: 12.35, turn: 20 }],
    'The gas is gone': [{ of: 'middle', from: [30, 14], log: 12.95, turn: 20 }],
    'The giants move': [{ of: 'middle', from: [50, 28], log: 13.25, turn: 20 }],
    'Worlds collide': [{ of: 'middle', from: [70, 16], log: 11.85, turn: 30 }],
    'The Moon': [{ of: 'Earth', from: [100, 14], log: 11.35, turn: 30 }],
    Oceans: [{ of: 'Earth', from: [140, 18], log: 11.4, turn: 30 }],
    'A long calm': [{ of: 'middle', from: [180, 24], log: 12.1, turn: 100, closer: -0.8 }],
    Today: [{ of: 'middle', from: [-66.9, 27.3], log: 13.1 }],
  },
  earth: {
    'A ball of molten rock': [
      { of: [8, 0], from: [190, 28], log: 6.75, turn: 25, closer: 0.1, light: [-0.8, 0.35, -0.1] },
      { at: 0.5, of: [-10, 75], from: [205, 13], log: 6.5, turn: -6, light: [0.5, 0.3, -0.5] },
    ],
    'The blow that made the Moon': [
      { of: 'touch', from: [200, 62], log: 7.5, turn: 10, closer: 0.8 },
      { at: 0.24, of: 'middle', from: [40, -28], log: 7.45, turn: -12 },
      { at: 0.46, of: 'middle', from: [16, 8], log: 7.62, turn: -20, closer: 0.1 },
      { at: 0.65, of: 'Moon', from: [-10, 20], log: 6.95, turn: 30 },
    ],
    'Rain for ages': [{ of: [10, 10], from: [180, 20], log: 6.6, turn: 20, light: [-0.85, 0.3, 0.1] }],
    'A world of water': [{ of: [10, 0], from: [180, 16], log: 6.55, turn: 18, light: [0.75, 0.4, 0.05] }],
    'Life in the sea': [{ of: [10, 10], from: [185, 40], log: 6.6, turn: 14 }],
    'Land rises, under a green sea': [{ of: [5, 20], from: [180, 30], log: 6.7, turn: 14 }],
    'An orange sky': [{ of: [10, 10], from: [180, 9], log: 6.55, turn: 14, light: [-0.9, 0.25, 0.25] }],
    'Oxygen, and then ice': [{ of: 'middle', from: [12, 20], log: 7.25, turn: 10 }, { at: 0.5, of: [0, 12], from: [160, 18], log: 6.6, turn: 14 }],
    'Pieces come together': [{ of: [10, 12], from: [160, 40], log: 6.9, turn: 14 }],
    'Nuna, a land of all lands': [{ of: 'middle', from: [30, 10], log: 7.22, turn: 10 }, { at: 0.55, of: 'Vilnius', from: [160, 36], log: 6.7, turn: 14 }],
    Rodinia: [{ of: 'middle', from: [45, 4], log: 7.22, turn: -10 }],
    'Snowball Earth': [{ of: [0, 12], from: [150, 14], log: 6.6, turn: 20, light: [-0.7, 0.3, -0.25] }],
    'The first animals': [{ of: 'Australia', from: [160, 35], log: 6.7, turn: 14 }],
    'The sea fills with animals': [{ of: 'North America', from: [160, 30], log: 6.7, turn: 14 }],
    'Land turns green': [{ of: 'Vilnius', from: [120, 44], log: 6.75, turn: 14 }, { at: 0.55, of: 'North America', from: [150, 40], log: 6.7, turn: 14 }],
    Pangaea: [{ of: 'middle', from: [20, 15], log: 7.2, turn: 10 }, { at: 0.5, of: 'middle', from: [35, -40], log: 7.05, turn: 14 }],
    'The worst of all': [{ of: 'Siberian Traps', from: [140, 34], log: 6.55, turn: 20, light: [-0.75, 0.4, 0.2] }, { at: 0.55, of: 'South America', from: [110, 30], log: 6.7, turn: 14 }],
    'The Atlantic opens': [{ of: 'Chicxulub', from: [120, 50], log: 6.8, turn: 14 }],
    Giants: [
      { of: 'giants/herd', from: [156, -7], log: 1.43, turn: 6, closer: 0.05 },
      { at: 0.3, of: 'giants/young', from: [176, -6], log: 0.8, turn: -8 },
      { at: 0.58, of: 'giants/head', from: [142, 12], log: 0.62, turn: 8, closer: 0.06 },
    ],
    'India on its way': [{ of: 'middle', from: [85, -14], log: 7.1, turn: 20 }],
    'A rock from space': [{ at: -0.12, of: 'Chicxulub', from: [165, 17], log: 6.5, turn: 14 }, { at: 0.4, of: 'middle', from: [-20, 10], log: 7.2, turn: 10 }],
    'The Himalayas rise': [{ of: 'India', from: [355, 36], log: 6.5, turn: 20 }],
    'Ice comes back': [{ of: 'Antarctica', from: [50, 36], log: 6.7, turn: 20 }],
    'Ice ages': [{ of: 'Vilnius', from: [150, 34], log: 6.6, turn: 20 }],
    Today: [{ of: 'middle', from: [12, 14], log: 7.36 }],
  },
};
