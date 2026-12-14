import type { EventDefinition } from '../../types.js';
import { ARMORY_WING_EVENTS } from './armory.js';
import { GROUNDS_WING_EVENTS } from './grounds.js';
import { GUEST_WING_EVENTS } from './guestWing.js';
import { LIBRARY_WING_EVENTS } from './library.js';
import { MAYBE_CASTLE_WING_EVENTS } from './maybeCastle.js';
import { SANCTUM_WING_EVENTS } from './sanctum.js';
import { STABLES_WING_EVENTS } from './stables.js';
import { TREASURY_WING_EVENTS } from './treasury.js';

export {
  ARMORY_WING_EVENTS,
  GROUNDS_WING_EVENTS,
  GUEST_WING_EVENTS,
  LIBRARY_WING_EVENTS,
  MAYBE_CASTLE_WING_EVENTS,
  SANCTUM_WING_EVENTS,
  STABLES_WING_EVENTS,
  TREASURY_WING_EVENTS,
};

export const WING_PACK_EVENTS: EventDefinition[] = [
  ...MAYBE_CASTLE_WING_EVENTS,
  ...ARMORY_WING_EVENTS,
  ...TREASURY_WING_EVENTS,
  ...STABLES_WING_EVENTS,
  ...LIBRARY_WING_EVENTS,
  ...SANCTUM_WING_EVENTS,
  ...GROUNDS_WING_EVENTS,
  ...GUEST_WING_EVENTS,
];
