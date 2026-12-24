import type { Site } from '@universe/engine';

const COLUMNS = 720;
const ROWS = 361;

/** How far sea level lies above the ellipsoid that satellites measure heights from. Made by pipeline/sea_level.py. */
export class SeaLevel {
  /** Centimetres every half a degree, from the north pole down and from Greenwich to the east. */
  private readonly grid: Int16Array;

  constructor(data: ArrayBuffer) {
    this.grid = new Int16Array(data);
    if (this.grid.length !== COLUMNS * ROWS) throw new Error(`${this.grid.length} heights instead of ${COLUMNS * ROWS}`);
  }

  /** Metres above the ellipsoid, or below it if negative. */
  at({ latitude, longitude }: Site): number {
    const row = Math.min(ROWS - 1, Math.max(0, (90 - latitude) * 2));
    const column = (((longitude % 360) + 360) % 360) * 2;
    const [top, left] = [Math.min(ROWS - 2, Math.floor(row)), Math.floor(column)];
    const [down, along] = [row - top, column - left];
    const value = (y: number, x: number) => this.grid[y * COLUMNS + (x % COLUMNS)]!;
    const upper = value(top, left) * (1 - along) + value(top, left + 1) * along;
    const lower = value(top + 1, left) * (1 - along) + value(top + 1, left + 1) * along;
    return (upper * (1 - down) + lower * down) / 100;
  }
}
