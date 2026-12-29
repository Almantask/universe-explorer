/*
 * The ridges of Mount Everest and its neighbours, roughly as they are today, in kilometres from the top: east, north,
 * and how high above the sea. They enclose the Western Cwm, a valley full of ice that opens to the west.
 */
const RIDGES: readonly (readonly (readonly [east: number, north: number, high: number])[])[] = [
  // The west ridge, the northeast ridge, and the north ridge with its col and Changtse.
  [[0, 0, 8.849], [-0.5, 0.05, 8.35], [-1.3, 0.12, 7.85], [-2.7, 0.3, 7.25], [-3.9, 0.9, 6.5], [-5, 1.9, 6.35]],
  [[0, 0, 8.849], [0.55, 0.32, 8.55], [1.2, 0.7, 8.3], [2.7, 1.7, 7.3], [4.4, 3, 6.4]],
  [[0.75, 0.45, 8.45], [0.55, 1.35, 7.6], [0.45, 2.3, 7.03], [0.2, 3.2, 7.54], [-0.1, 5, 6.4]],
  // By the south top and the south col to Lhotse, on to the east, and back west along Nuptse.
  [[0, 0, 8.849], [0.2, -0.33, 8.74], [0.75, -1.15, 8.25], [1.15, -1.95, 7.91], [0.95, -3.1, 8.516], [2.2, -3.2, 8.38], [4.6, -2.7, 7]],
  [[0.95, -3.1, 8.516], [-0.3, -3.35, 7.75], [-1.7, -3.45, 7.861], [-3.2, -3.35, 7.2], [-4.4, -3.05, 6.5], [-5.3, -2.9, 5.7]],
  // Ribs that come down from them.
  [[-0.5, 0.05, 8.3], [-0.6, -0.75, 7.3]],
  [[-1.7, -3.45, 7.8], [-1.9, -4.7, 6.2]],
  [[0.95, -3.1, 8.45], [0.9, -4.6, 6.2]],
  [[-1.3, 0.12, 7.8], [-1.5, 1.5, 6.2]],
  [[1.2, 0.7, 8.2], [2.3, -0.5, 6.3]],
];
/** The floor of the valley between them, down to where its ice breaks up and falls over a step. */
const VALLEY = [[0.75, -1.85, 7], [-0.4, -1.65, 6.62], [-1.9, -1.5, 6.33], [-3.4, -1.3, 6.08], [-4.1, -1.25, 5.55], [-5.6, -1.5, 5.2]] as const;
/** How steep the walls below the ridges are, and how far it is from the middle of the valley to its sides. */
const [WALL, HALF] = [1.42, 0.62];

/** The nearest place on a line: how far away it is, and how high the line is there. */
function nearest(line: readonly (readonly [number, number, number])[], east: number, north: number, each: (away: number, high: number) => void): void {
  for (let i = 1; i < line.length; i++) {
    const [[ax, ay, az], [bx, by, bz]] = [line[i - 1]!, line[i]!];
    const [dx, dy] = [bx - ax, by - ay];
    const share = Math.min(1, Math.max(0, ((east - ax) * dx + (north - ay) * dy) / (dx * dx + dy * dy)));
    each(Math.hypot(east - ax - share * dx, north - ay - share * dy), az + (bz - az) * share);
  }
}

/** How high the ground is there, in kilometres, for places not too far away. */
export function massifAt(east: number, north: number): number {
  // Valleys around them are full of rubble and ice, so none is very deep.
  let high = 5.05 - 0.16 * Math.max(0, Math.hypot(east, north) - 4.4);
  // Walls get flatter towards their feet.
  for (const ridge of RIDGES) nearest(ridge, east, north, (away, top) => (high = Math.max(high, top - WALL * away * (1 - 0.11 * Math.min(3, away)))));
  nearest(VALLEY, east, north, (away, floor) => {
    if (away < HALF) high = Math.max(high, floor + 0.12 * (away / HALF) ** 4);
  });
  return high;
}
