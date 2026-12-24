import type { Landmark } from './landmark';
import { VILNIUS_BERNARDINES } from './vilnius-bernardines';
import { VILNIUS_CATHEDRAL } from './vilnius-cathedral';
import { VILNIUS_DAWN } from './vilnius-dawn';
import { VILNIUS_HILLS } from './vilnius-hills';
import { VILNIUS_PALACE } from './vilnius-palace';
import { VILNIUS_PETER_PAUL } from './vilnius-peter-paul';
import { VILNIUS_UNIVERSITY } from './vilnius-university';

/** The landmarks of Vilnius, from the castle through the Old Town to the television tower. */
export const VILNIUS: readonly Landmark[] = [
  ...VILNIUS_CATHEDRAL,
  ...VILNIUS_PALACE,
  ...VILNIUS_BERNARDINES,
  ...VILNIUS_UNIVERSITY,
  ...VILNIUS_DAWN,
  ...VILNIUS_PETER_PAUL,
  ...VILNIUS_HILLS,
];
