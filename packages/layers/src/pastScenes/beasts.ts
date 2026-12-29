import { sculptBody, type Body, type Sculpted } from './body';
import { PEOPLE } from './person';
import { pterosaur } from './pterosaur';
import { sculptSauropod } from './sauropod';
import { survivor } from './survivor';
import { trex } from './trex';
import { tiktaalik } from './tiktaalik';
import { triceratops } from './triceratops';

/** All animals that are sculpted, by their names. */
export const BODIES = { trex, triceratops, pterosaur, tiktaalik, survivor, ...PEOPLE } satisfies Record<string, Body>;

export type BeastTask =
  | { beast: 'sauropod'; young: boolean; /** How fine, in metres, and how much finer its head is. */ cell: number; fine: number | null }
  | { beast: keyof typeof BODIES; /** How many times as coarse as at its best. */ coarse: number };

export const sculptBeast = (task: BeastTask): Sculpted[] => (task.beast === 'sauropod' ? sculptSauropod(task.young, task.cell, task.fine) : sculptBody(BODIES[task.beast], task.coarse));
