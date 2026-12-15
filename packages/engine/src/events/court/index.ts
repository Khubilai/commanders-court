import type { EventDefinition } from '../../types.js';
import {
  CREATURE_EVENTS,
  CREATURE_HOOK_EVENTS,
  NEGATIVE_CREATURE_EVENTS,
  NEGATIVE_OPINION_THRESHOLD,
  POSITIVE_CREATURE_EVENTS,
  POSITIVE_OPINION_THRESHOLD,
  buildCreatureEvent,
  getCreatureOpinionValence,
  selectCreatureForEvent,
  type BuildCreatureEventOptions,
  type SelectCreatureEventOptions,
  type SelectedCreatureCandidate,
} from './creatureHooks.js';
import { CRISIS_EVENTS } from './crises.js';
import { FACTION_WAR_EVENTS } from './factionEvents.js';
import { COURT_OFFICE_EVENTS } from './offices.js';
import { TRAIT_CLASH_EVENTS } from './traitClashes.js';

export {
  COURT_OFFICE_EVENTS,
  CREATURE_EVENTS,
  CREATURE_HOOK_EVENTS,
  CRISIS_EVENTS,
  FACTION_WAR_EVENTS,
  NEGATIVE_CREATURE_EVENTS,
  NEGATIVE_OPINION_THRESHOLD,
  POSITIVE_CREATURE_EVENTS,
  POSITIVE_OPINION_THRESHOLD,
  TRAIT_CLASH_EVENTS,
  buildCreatureEvent,
  getCreatureOpinionValence,
  selectCreatureForEvent,
  type BuildCreatureEventOptions,
  type SelectCreatureEventOptions,
  type SelectedCreatureCandidate,
};

export const COURT_AND_CRISIS_EVENTS: EventDefinition[] = [
  ...CRISIS_EVENTS,
  ...COURT_OFFICE_EVENTS,
  ...TRAIT_CLASH_EVENTS,
  ...CREATURE_HOOK_EVENTS,
  ...FACTION_WAR_EVENTS,
];
