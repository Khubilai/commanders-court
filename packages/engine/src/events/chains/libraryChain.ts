import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  getFallbackSpellCard,
  hasTrait,
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveChainActors,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const LIBRARY_CHAIN_EVENTS: EventDefinition[] = [
  {
    id: 'chain_library_heist',
    wing: 'library',
    source: 'followup',
    cooldown: 4,
    baseWeight: 20,
    isFollowUpOnly: true,
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell ?? getFallbackSpellCard(state, 'library');
      const cmdr = state.commander;
      const actors = resolveChainActors(ctx);
      // Prefer a Scheming or Chaotic active minion as the midnight burglar if not explicitly cast
      const active = state.minions.filter((m) => !m.sideboarded);
      const schemer =
        (!actors.m1Replaced && actors.m1) ||
        active.find((m) => hasTrait(m, 'scheming') || hasTrait(m, 'chaotic')) ||
        actors.m1;
      const burglarName = schemer ? schemer.name : actors.m1Name;
      const witness =
        actors.m2 && actors.m2.id !== schemer?.id
          ? actors.m2
          : active.find((m) => m.id !== schemer?.id);
      const witnessName = witness ? witness.name : actors.m2Name;
      const absenceNote = actors.m1Replaced ? actors.m1AbsenceNote : '';

      const choices: EventChoice[] = [
        {
          label: `Drop the iron Library grilles and put the stacks under full Lockdown`,
          sub: `Sets Grand Library Lockdown flag. Authority +9, ${burglarName} gets Tapped Out (-18 Opinion).`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            setCastleFlag(state, 'library_lockdown', true);
            if (schemer) {
              addTempTrait(schemer, 'tapped_out', 2);
              addMemory(schemer, `Trapped me under the Library Lockdown`, -18, 5);
            }
            if (witness) addMemory(witness, `Secured the Restricted Stacks!`, 14, 4);
            return `*CLANG!* Heavy iron bars slam shut around ${spell.name}. ${burglarName} drops their grappling hook with a sheepish cough.`;
          },
        },
        {
          label: `Quietly pardon ${burglarName} and slip them a "clandestine copy" for emergencies`,
          sub: `${burglarName} adores your dark pragmatism (+20 Opinion)—and word spreads in 2 turns...`,
          tags: ['scheming', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'chaotic']) - 6,
          run: () => {
            setCastleFlag(state, 'library_heist_pardoned', true);
            if (schemer) {
              addMemory(schemer, `Became my Library heist accomplice!`, 20, 5);
              addTempTrait(schemer, 'hexproof_ego', 3);
            }
            queueFollowUp(state, {
              eventId: 'chain_library_heist_aftermath',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: schemer?.id,
              m2Id: witness?.id,
              payload: {
                originalM1Name: burglarName,
                originalM2Name: witnessName,
              },
            });
            return `You tap a finger to your lips and hand ${burglarName} a secret bookmark for ${spell.name}. "Just don't cast it before dessert."`;
          },
        },
        {
          label: `Turn the botched midnight heist into a hilarious slumber-party study session`,
          sub: `Stress -12, both minions warm up (+12 Opinion each), Authority -2.`,
          tags: ['generous', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'humble']) - 12,
          run: () => {
            state.authority = clamp(state.authority - 2, 0, 100);
            if (schemer) addMemory(schemer, `Midnight Library hot cocoa instead of jail!`, 12, 4);
            if (witness) addMemory(witness, `Wholesome midnight Library truce`, 12, 4);
            return `Instead of calling the guards, you pull out three mugs of hot cocoa and read ${spell.name}'s rulings together until dawn.`;
          },
        },
      ];

      return {
        id: 'chain_library_heist',
        wing: 'library',
        source: 'followup',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1: schemer,
        m2: witness,
        headline: `Midnight Heist in the Grand Library!`,
        body: `Locking away ${spell.name} only made it more tempting! At midnight, silver bells jingle across the Grand Library as ${burglarName}${absenceNote} dangles upside-down from a silk rope trying to swipe ${spell.name} right under ${witnessName}'s nose.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1: schemer, m2: witness }),
      };
    },
  },
  {
    id: 'chain_library_heist_aftermath',
    wing: 'library',
    source: 'followup',
    cooldown: 5,
    baseWeight: 20,
    isFollowUpOnly: true,
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell ?? getFallbackSpellCard(state, 'library');
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name, m1AbsenceNote } = resolveChainActors(ctx);

      const choices: EventChoice[] = [
        {
          label: `Declare "Open-Stacks Amnesty Day" and let the whole Court study ${spell.name}`,
          sub: `All active minions gain +14 Opinion, Stress -10, clears lockdown tension.`,
          tags: ['generous', 'honest'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'honest']) - 10,
          run: () => {
            setCastleFlag(state, 'library_lockdown', false);
            setCastleFlag(state, 'library_amnesty_declared', true);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Grand Library Open-Stacks Amnesty!`, 14, 5));
            return `Every velvet rope in the Grand Library comes down! ${m1Name} leads a surprisingly scholarly tour of the Restricted Wing.`;
          },
        },
        {
          label: `Spin the heist into a legendary folk ballad about your cleverness`,
          sub: `Authority +9, you gain Main Character Aura (3t), ${m1Name} grins (+12 Opinion).`,
          tags: ['bold', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            addTempTrait(cmdr, 'inspiring_aura', 3);
            if (m1) addMemory(m1, `Immortalized our ${spell.name} heist in song!`, 12, 4);
            return `By dinner, the bards are singing about how you outsmarted your own Library wards. Even ${m2Name} hums the chorus.`;
          },
        },
        {
          label: `Quietly recover ${spell.name} and install a glowing glyph alarm`,
          sub: `Authority +6, gain Hexproof Ego (3t), sets Grand Library Lockdown.`,
          tags: ['cautious', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'lawful']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            addTempTrait(cmdr, 'hexproof_ego', 3);
            setCastleFlag(state, 'library_lockdown', true);
            return `The scroll returns to its glass case—now guarded by an obnoxious blue alarm rune that shouts "PAY THE {1}!" at intruders.`;
          },
        },
      ];

      return {
        id: 'chain_library_heist_aftermath',
        wing: 'library',
        source: 'followup',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Whispers of the Midnight ${spell.name} Caper`,
        body: `Gossip travels faster than an Instant in this keep! Everyone in the Great Hall now knows ${m1Name}${m1AbsenceNote} pulled off a midnight raid on ${spell.name} with your wink and nod, and ${m2Name} wants to know if the Restricted Wing is officially a free-for-all.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
