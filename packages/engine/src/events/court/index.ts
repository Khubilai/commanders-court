import type { EventDefinition } from '../../types.js';
import { CREATURE_HOOK_EVENTS } from './creatureHooks.js';
import { CRISIS_EVENTS } from './crises.js';
import { COURT_OFFICE_EVENTS } from './offices.js';
import { TRAIT_CLASH_EVENTS } from './traitClashes.js';

export {
  COURT_OFFICE_EVENTS,
  CREATURE_HOOK_EVENTS,
  CRISIS_EVENTS,
  TRAIT_CLASH_EVENTS,
};

export const COURT_AND_CRISIS_EVENTS: EventDefinition[] = [
  ...CRISIS_EVENTS,
  ...COURT_OFFICE_EVENTS,
  ...TRAIT_CLASH_EVENTS,
  ...CREATURE_HOOK_EVENTS,
];
