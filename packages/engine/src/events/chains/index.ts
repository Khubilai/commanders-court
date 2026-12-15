import type { EventDefinition } from '../../types.js';
import { ARMORY_CHAIN_EVENTS } from './armoryChain.js';
import { GROUNDS_CHAIN_EVENTS } from './groundsChain.js';
import { LIBRARY_CHAIN_EVENTS } from './libraryChain.js';
import { MAYBE_CASTLE_CHAIN_EVENTS } from './maybeCastleChain.js';
import { OFFICE_CHAIN_EVENTS } from './officeChain.js';
import { TREASURY_CHAIN_EVENTS } from './treasuryChain.js';

export {
  ARMORY_CHAIN_EVENTS,
  GROUNDS_CHAIN_EVENTS,
  LIBRARY_CHAIN_EVENTS,
  MAYBE_CASTLE_CHAIN_EVENTS,
  OFFICE_CHAIN_EVENTS,
  TREASURY_CHAIN_EVENTS,
};

export const CASTLE_CHAIN_EVENTS: EventDefinition[] = [
  ...ARMORY_CHAIN_EVENTS,
  ...TREASURY_CHAIN_EVENTS,
  ...OFFICE_CHAIN_EVENTS,
  ...GROUNDS_CHAIN_EVENTS,
  ...LIBRARY_CHAIN_EVENTS,
  ...MAYBE_CASTLE_CHAIN_EVENTS,
];
