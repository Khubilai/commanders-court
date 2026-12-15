import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventChoice, EventDefinition } from '../../types.js';
import { injectCommanderBonusChoice } from '../bonusChoices.js';
import {
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveEventCast,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const LIBRARY_WING_EVENTS: EventDefinition[] = [
  {
    id: 'wing_library_ramp_expedition',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredCategories: ['instant', 'sorcery'],
    requiredTags: ['ramp'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Send ${m1Name} out on a full Turn-2 mana-surveying expedition`,
          sub: `Authority +7, you gain Mana-Flooded (2t), ${m1Name} gets Overworked (-10 Opinion).`,
          tags: ['ambitious', 'greedy'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'greedy']),
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            addTempTrait(cmdr, 'mana_flooded', 2);
            if (m1) {
              addTempTrait(m1, 'overworked', 2);
              addMemory(m1, `Sent me hiking for ${spell.name}`, -10, 4);
            }
            return `${m1Name} trudges back through the castle gates hauling two fresh basic lands on a wheelbarrow. Your mana curve has never looked thicker.`;
          },
        },
        {
          label: `Turn the ${spell.name} scroll into a scenic Court field trip`,
          sub: `All active minions gain +9 Opinion, Stress -10, Authority -2.`,
          tags: ['generous', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'cautious']) - 10,
          run: () => {
            state.authority = clamp(state.authority - 2, 0, 100);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Scenic ${spell.name} expedition`, 9, 4));
            return `Half the Great Hall brings sketchbooks and trail mix. You only find one untapped land, yet ${m2Name} swears it was the best afternoon all campaign.`;
          },
        },
        {
          label: `Have ${m2Name} redraw the Library survey maps to claim the neighbor's forest`,
          sub: `Authority +8, ${m2Name} loves the scheme (+14 Opinion), honest minions raise eyebrows.`,
          tags: ['scheming', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'bold']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            setCastleFlag(state, 'borrowed_neighbor_forest', true);
            if (m2) addMemory(m2, `Redrew the ${spell.name} survey maps`, 14, 4);
            return `With one bold stroke of green ink, your Castle Grounds mysteriously expand by forty acres. Nobody at the table notices until Turn 5.`;
          },
        },
      ];

      return {
        id: 'wing_library_ramp_expedition',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Grand Library Survey: Casting ${spell.name}`,
        body: `The librarians unroll ${spell.name} across the long oak map table, revealing glowing ley-lines stretching beyond the castle walls. ${m1Name} is already lacing up muddy boots while ${m2Name} argues you should just "stay inside and miss land drops like a dignified royal."`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_library_draw_bookclub',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredCategories: ['instant', 'sorcery'],
    requiredTags: ['card_draw'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Pull an all-nighter devouring ${spell.name} for maximum card advantage`,
          sub: `Authority +8, you gain Main Character Aura (3t) & +8 Stress from caffeine jitters.`,
          tags: ['ambitious', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'bold']) + 8,
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            addTempTrait(cmdr, 'inspiring_aura', 3);
            if (m1) addMemory(m1, `Impressed by your ${spell.name} binge`, 10, 4);
            return `Seven espresso shots and eleven drawn cards later, you have to discard down to hand size—yet your brain is operating on a fourth dimension.`;
          },
        },
        {
          label: `Host a cozy candlelight reading circle around ${spell.name}`,
          sub: `${m1Name} & ${m2Name} bond (+14 Opinion each), Stress -12.`,
          tags: ['generous', 'humble'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'humble']) - 12,
          run: () => {
            if (m1) addMemory(m1, `Cozy ${spell.name} book club`, 14, 5);
            if (m2) addMemory(m2, `Cozy ${spell.name} book club`, 14, 5);
            return `Blankets, warm tea, and zero forced discards! Even ${m2Name} admits the flavor text on page four brought a tear to their eye.`;
          },
        },
        {
          label: `Hoard the scroll in your private study and lock the Library doors`,
          sub: `Gain Hexproof Ego (3t), Authority +5, ${m1Name} resents being shut out (-14 Opinion).`,
          tags: ['greedy', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['greedy', 'cautious']),
          run: () => {
            addTempTrait(cmdr, 'hexproof_ego', 3);
            state.authority = clamp(state.authority + 5, 0, 100);
            setCastleFlag(state, 'library_lockdown', true);
            if (m1) addMemory(m1, `Locked me out of the Grand Library`, -14, 4);
            queueFollowUp(state, {
              eventId: 'chain_library_heist',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: m1?.id,
              m2Id: m2?.id,
              payload: { originalM1Name: m1Name, originalM2Name: m2Name },
            });
            return `Card advantage is for the Sovereign alone. You bolt the heavy oak Library doors while ${m1Name} slides passive-aggressive bookmarks underneath.`;
          },
        },
      ];

      return {
        id: 'wing_library_draw_bookclub',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Forbidden Reading Hour: ${spell.name}`,
        body: `Stacks of glowing parchment have tumbled off the upper gallery of the Grand Library after ${m1Name} cracked open ${spell.name}. Arcane wisdom—and alarming amounts of dust—is swirling around ${m2Name}'s head.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_library_removal_bounty',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredCategories: ['instant', 'sorcery'],
    requiredTags: ['removal'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Point ${spell.name} dramatically at the rival board and keep it strictly external`,
          sub: `Authority +7, both minions breathe a huge sigh of relief (+10 Opinion each).`,
          tags: ['honest', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'loyal']) - 6,
          run: () => {
            state.authority = clamp(state.authority + 7, 0, 100);
            if (m1) addMemory(m1, `Kept ${spell.name} aimed at our enemies`, 10, 4);
            if (m2) addMemory(m2, `Kept ${spell.name} aimed at our enemies`, 10, 4);
            return `"Relax, you two—I'm saving ${spell.name} for whoever drops a Craterhoof." Both courtiers visibly unclench.`;
          },
        },
        {
          label: `Leave the target line blank on the Library board to keep everyone obedient`,
          sub: `Authority +10, ${m1Name} gets Boardwipe Paranoid (-12 Opinion), plots slow down.`,
          tags: ['scheming', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['scheming', 'cruel']),
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            if (m1) {
              addTempTrait(m1, 'boardwipe_paranoid', 3);
              addMemory(m1, `Dangled ${spell.name} over my head`, -12, 4);
            }
            state.plots.forEach((p) => {
              p.progress = Math.max(0, p.progress - 12);
            });
            return `Nothing keeps a rebellious Court polite quite like an open-ended ${spell.name} scroll taped right above the breakfast buffet.`;
          },
        },
        {
          label: `Let ${m2Name} fire ${spell.name} at a nuisance gargoyle outside the Library window`,
          sub: `${m2Name} gets Unbothered & Vibing (+18 Opinion), Stress -8, Authority +2.`,
          tags: ['chaotic', 'bold'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'bold']) - 8,
          run: () => {
            state.authority = clamp(state.authority + 2, 0, 100);
            if (m2) {
              addTempTrait(m2, 'vibing', 3);
              addMemory(m2, `Let me test-fire ${spell.name}!`, 18, 5);
            }
            return `*POOF!* The noisy gargoyle vanishes cleanly off the ledge. Terrible threat assessment, immaculate stress relief.`;
          },
        },
      ];

      return {
        id: 'wing_library_removal_bounty',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Eviction Scroll Drawn: ${spell.name}`,
        body: `A crisp removal scroll—${spell.name}—has been pulled from the Grand Library's "Emergency Solutions" shelf. ${m1Name} immediately accuses ${m2Name} of being "the obvious threat at this table," and both are edging toward the exits.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_library_boardwipe_panic',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredCategories: ['instant', 'sorcery'],
    requiredTags: ['boardwipe'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Chain ${spell.name} back to the Library shelf and promise "no resets today"`,
          sub: `All active minions gain +12 Opinion, Stress -10, Authority -4.`,
          tags: ['generous', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'cautious']) - 10,
          run: () => {
            state.authority = clamp(state.authority - 4, 0, 100);
            setCastleFlag(state, 'no_wipe_pact', true);
            setCastleFlag(state, 'library_lockdown', true);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Locked away ${spell.name} for us`, 12, 4));
            queueFollowUp(state, {
              eventId: 'chain_library_heist',
              dueTurn: state.turn + 2,
              spellId: spell.id,
              m1Id: m1?.id,
              m2Id: m2?.id,
              payload: { originalM1Name: m1Name, originalM2Name: m2Name },
            });
            return `A collective exhale rattles the stained-glass windows. ${m1Name} climbs out from underneath a bookshelf and cancels their bunker lease.`;
          },
        },
        {
          label: `Keep ${spell.name} open on your lectern as a "nuclear deterrent"`,
          sub: `Authority +10, ${m1Name} & ${m2Name} become Boardwipe Paranoid (-10 Opinion each).`,
          tags: ['ambitious', 'cruel'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'cruel']),
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            if (m1) {
              addTempTrait(m1, 'boardwipe_paranoid', 3);
              addMemory(m1, `Threatened the Court with ${spell.name}`, -10, 4);
            }
            if (m2) {
              addTempTrait(m2, 'boardwipe_paranoid', 3);
              addMemory(m2, `Threatened the Court with ${spell.name}`, -10, 4);
            }
            return `Nobody dares overextend into the Great Hall while your hand hovers casually above ${spell.name}. Tense, yet terrifyingly effective.`;
          },
        },
        {
          label: `Run a hilarious fire-safety evacuation rehearsal with ${m2Name}`,
          sub: `Authority +4, ${m2Name} cheers (+12 Opinion), you gain Tapped Out (2t).`,
          tags: ['lawful', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'chaotic']),
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            addTempTrait(cmdr, 'tapped_out', 2);
            if (m2) addMemory(m2, `Made me Boardwipe Safety Warden`, 12, 4);
            return `${m2Name} puts on a neon sash and directs everyone single-file toward the Command Zone stairs. Total chaos, zero casualties.`;
          },
        },
      ];

      return {
        id: 'wing_library_boardwipe_panic',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Restricted Shelf Alert: ${spell.name} Unchained!`,
        body: `Someone accidentally knocked the velvet chain off ${spell.name} in the Grand Library's Restricted Wing, and the tome is now pulsing with world-ending glare. ${m1Name} is already building a fort out of encyclopedias while ${m2Name} shrieks, "I JUST GOT MY +1/+1 COUNTERS!"`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_library_counterspell_veto',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredCategories: ['instant', 'sorcery'],
    requiredTags: ['counterspell'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Keep ${spell.name} tucked in your sleeve and enjoy total peace and quiet`,
          sub: `Gain Hexproof Ego (3t), Authority +7, Stress -8.`,
          tags: ['cautious', 'lawful'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'lawful']) - 8,
          run: () => {
            addTempTrait(cmdr, 'hexproof_ego', 3);
            state.authority = clamp(state.authority + 7, 0, 100);
            return `You simply set ${spell.name} face-down beside your goblet with two untapped lands. Miraculously, nobody interrupts your afternoon nap.`;
          },
        },
        {
          label: `Let ${m1Name} veto ${m2Name}'s terrible menu proposal with ${spell.name}`,
          sub: `${m1Name} beams (+18 Opinion), ${m2Name} pouts (-16 Opinion), Authority +3.`,
          tags: ['chaotic', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['chaotic', 'scheming']),
          run: () => {
            state.authority = clamp(state.authority + 3, 0, 100);
            if (m1) addMemory(m1, `Let me counter ${m2Name}'s terrible idea`, 18, 5);
            if (m2) {
              addMemory(m2, `Countered my banquet menu!`, -16, 4);
              addTempTrait(m2, 'goaded', 2);
            }
            return `"In response to boiled cabbage night—${spell.name}!" ${m1Name} flips the scroll onto the table to thunderous applause from the kitchens.`;
          },
        },
        {
          label: `Institute a strict "No Countering Casual Conversation" Library rule`,
          sub: `${m2Name} thanks you (+14 Opinion), Stress -6, Authority -2.`,
          tags: ['honest', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['honest', 'generous']) - 6,
          run: () => {
            state.authority = clamp(state.authority - 2, 0, 100);
            if (m2) addMemory(m2, `Stopped petty Library counters`, 14, 4);
            return `A crisp sign goes up by the Reading Room arch: "SAVE YOUR {U}{U} FOR ACTUAL THREATS." Morale improves immediately.`;
          },
        },
      ];

      return {
        id: 'wing_library_counterspell_veto',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Grand Library Veto: ${spell.name} on Standby`,
        body: `Ever since ${spell.name} was shelved near the front desk of the Grand Library, nobody can finish a sentence without someone holding up a finger and asking, "Does that resolve?" ${m1Name} and ${m2Name} are locked in a cold war over dinner plans.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_library_tutor_blackmarket',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredCategories: ['instant', 'sorcery'],
    requiredTags: ['tutor'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Use ${spell.name} to fetch the exact combo piece—and shuffle for five whole minutes`,
          sub: `Authority +9, you gain Combo Monologuing (2t), ${m2Name} yawns (-8 Opinion).`,
          tags: ['ambitious', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['ambitious', 'scheming']),
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            addTempTrait(cmdr, 'monologuing', 2);
            if (m2) addMemory(m2, `Shuffled the Library for five minutes`, -8, 3);
            return `You pull the exact scroll you needed from deep inside the 99, then riffle-shuffle the entire Grand Library catalog twice for good measure.`;
          },
        },
        {
          label: `Let ${m1Name} pick their favorite card out of the Library index`,
          sub: `${m1Name} gets Main Character Aura (+22 Opinion); Stress -8.`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'loyal']) - 8,
          run: () => {
            if (m1) {
              addTempTrait(m1, 'inspiring_aura', 3);
              addMemory(m1, `Let me pick with ${spell.name}!`, 22, 5);
            }
            return `${m1Name} spends ten ecstatic seconds flipping through the Library index and pulls a completely chaotic pet card. Zero regrets.`;
          },
        },
        {
          label: `Just grab a basic land with ${spell.name} to flex supreme confidence`,
          sub: `Gain Hexproof Ego (3t), Stress -12, everyone is weirdly terrified (+6 Authority).`,
          tags: ['humble', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['humble', 'chaotic']) - 12,
          run: () => {
            addTempTrait(cmdr, 'hexproof_ego', 3);
            state.authority = clamp(state.authority + 6, 0, 100);
            return `Using ${spell.name} for a humble basic land sends such unhinged power-move energy through the Grand Library that ${m2Name} drops their quill.`;
          },
        },
      ];

      return {
        id: 'wing_library_tutor_blackmarket',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Index Search in the Stacks: ${spell.name}`,
        body: `The Grand Library's brass card-catalog drawers slide open by themselves as ${spell.name} shimmers to life. ${m1Name} whispers that they know where the spicy win-con is shelved, while ${m2Name} begs you not to spend twenty minutes shuffling afterward.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_library_reanimate_crypts',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredCategories: ['instant', 'sorcery'],
    requiredTags: ['reanimate'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx, {
        preferAbilities: ['graveyard_recursion', 'death_trigger'],
      });

      const choices: EventChoice[] = [
        {
          label: `Recite ${spell.name} at full volume and haul value straight out of the Crypts`,
          sub: `Authority +9, you gain Graveyard Mulch (2t), Undying/Sadistic minions cheer (+14 Opinion).`,
          tags: ['bold', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            addTempTrait(cmdr, 'reanimated_odor', 2);
            state.minions
              .filter(
                (m) =>
                  !m.sideboarded &&
                  (m.permTraits.includes('undying') || m.permTraits.includes('sadistic')),
              )
              .forEach((m) => addMemory(m, `Glorious ${spell.name} necromancy!`, 14, 4));
            return `The Crypt trapdoor blasts open in a cloud of spooky green mist. Your boots are covered in cemetery moss, yet the value is undeniable.`;
          },
        },
        {
          label: `Air out the Library with lavender incense before casting ${spell.name}`,
          sub: `${m2Name} thanks you (+16 Opinion), Stress -10, Authority +3.`,
          tags: ['cautious', 'generous'],
          stressDelta: stressDeltaFor(cmdr, ['cautious', 'generous']) - 10,
          run: () => {
            state.authority = clamp(state.authority + 3, 0, 100);
            if (m2) addMemory(m2, `Deodorized the ${spell.name} ritual`, 16, 4);
            return `Civilized necromancy! The Crypts stay tidy, the scrolls don't smell like damp mulch, and even the Pious courtiers stop coughing.`;
          },
        },
        {
          label: `Put ${m1Name} on Crypt-stair cleanup duty`,
          sub: `${m1Name} gets Graveyard Mulch (-14 Opinion), Authority +6, you stay spotless.`,
          tags: ['cruel', 'greedy'],
          stressDelta: stressDeltaFor(cmdr, ['cruel', 'greedy']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m1) {
              addTempTrait(m1, 'reanimated_odor', 3);
              addMemory(m1, `Stuck me on ${spell.name} Crypt duty`, -14, 4);
            }
            return `You stay high and dry in the Library gallery while ${m1Name} sweeps suspicious cobwebs off the catacomb steps.`;
          },
        },
      ];

      return {
        id: 'wing_library_reanimate_crypts',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Rattling Below the Stacks: ${spell.name}`,
        body: `The ink on ${spell.name} has turned icy cold, and the iron trapdoor connecting the Grand Library to the Crypts is rattling like a tea kettle. ${m1Name} claims it's "free recursion," while ${m2Name} pinches their nose against the unmistakable scent of Graveyard Mulch.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_library_tokens_printing',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 14,
    requiredCategories: ['instant', 'sorcery'],
    requiredTags: ['tokens'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Let the scroll finish printing—more 1/1s means more chump blockers!`,
          sub: `Authority +8, ${m1Name} cheers (+14 Opinion), ${m2Name} loses their chair (-10 Opinion).`,
          tags: ['bold', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['bold', 'chaotic']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            if (m1) addMemory(m1, `Embraced the ${spell.name} swarm!`, 14, 4);
            if (m2) addMemory(m2, `Lost my reading chair to 1/1 tokens`, -10, 4);
            return `A joyful avalanche of tiny tokens pours off the Library tables and forms a disciplined honor guard down the hall. We're going wide tonight!`;
          },
        },
        {
          label: `Recruit the extra tokens to reshelve the entire Grand Library`,
          sub: `Stress -12, Authority +4, Perfectionist/Cautious minions applaud (+12 Opinion).`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']) - 12,
          run: () => {
            state.authority = clamp(state.authority + 4, 0, 100);
            state.minions
              .filter(
                (m) =>
                  !m.sideboarded &&
                  (m.permTraits.includes('perfectionist') || m.permTraits.includes('cautious')),
              )
              .forEach((m) => addMemory(m, `Organized the Library with ${spell.name}`, 12, 4));
            return `Turns out twenty tiny tokens alphabetize spells in record time—even if they stack all the red instants by "coolest explosions."`;
          },
        },
        {
          label: `Throw a chaotic token banquet in the Great Hall`,
          sub: `All active minions gain +9 Opinion, you gain Unbothered & Vibing (2t), Authority -3.`,
          tags: ['generous', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'chaotic']) - 8,
          run: () => {
            state.authority = clamp(state.authority - 3, 0, 100);
            addTempTrait(cmdr, 'vibing', 2);
            state.minions
              .filter((m) => !m.sideboarded)
              .forEach((m) => addMemory(m, `Fun ${spell.name} token feast`, 9, 4));
            return `Tiny paper crowns for everyone! The castle kitchen runs out of jam, yet morale hits an all-time high.`;
          },
        },
      ];

      return {
        id: 'wing_library_tokens_printing',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Runaway Duplication Scroll: ${spell.name}`,
        body: `Someone sneezed onto ${spell.name} in the Grand Library's scriptorium, and now miniature tokens are hopping off the parchment faster than anyone can count dice. ${m1Name} is adopting six of them while ${m2Name} tries to defend their favorite armchair.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
  {
    id: 'wing_library_sacrifice_ledger',
    wing: 'library',
    source: 'spell',
    cooldown: 3,
    baseWeight: 13,
    requiredCategories: ['instant', 'sorcery'],
    requiredTags: ['sacrifice'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);

      const choices: EventChoice[] = [
        {
          label: `Inform ${m1Name} that "value requires small personal sacrifices"`,
          sub: `Authority +9, you gain Main Character Aura (3t), ${m1Name} is outraged (-20 Opinion).`,
          tags: ['cruel', 'ambitious'],
          stressDelta: stressDeltaFor(cmdr, ['cruel', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 9, 0, 100);
            addTempTrait(cmdr, 'inspiring_aura', 3);
            if (m1) {
              addMemory(m1, `Tried to sacrifice me for ${spell.name}!`, -20, 5);
              addTempTrait(m1, 'boardwipe_paranoid', 3);
            }
            return `${m1Name} escapes with only a singed cloak—and a newly printed grievance petition signed in furious red ink.`;
          },
        },
        {
          label: `Substitute an expired pantry ham to satisfy ${spell.name}'s additional cost`,
          sub: `Stress -10, both minions cheer (+14 Opinion each), Authority -2.`,
          tags: ['generous', 'chaotic'],
          stressDelta: stressDeltaFor(cmdr, ['generous', 'chaotic']) - 10,
          run: () => {
            state.authority = clamp(state.authority - 2, 0, 100);
            if (m1) addMemory(m1, `Used a pantry ham instead of me!`, 14, 5);
            if (m2) addMemory(m2, `Hilarious ${spell.name} loophole`, 14, 4);
            return `Surprisingly, the dark arcane runes accept a three-week-old ham without complaint. Every 1/1 in the keep sends you a fruit basket.`;
          },
        },
        {
          label: `Have ${m2Name} draft a strict "Volunteer Rotation Waiver"`,
          sub: `Authority +5, ${m2Name} gets Overworked (-8 Opinion), Sadistic minions grin (+10 Opinion).`,
          tags: ['lawful', 'scheming'],
          stressDelta: stressDeltaFor(cmdr, ['lawful', 'scheming']),
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m2) {
              addTempTrait(m2, 'overworked', 2);
              addMemory(m2, `Made me draft sacrifice waivers`, -8, 4);
            }
            state.minions
              .filter((m) => !m.sideboarded && m.permTraits.includes('sadistic'))
              .forEach((m) => addMemory(m, `Proper ${spell.name} paperwork`, 10, 4));
            return `Now nobody can complain about Aristocrats value—it's right there in Paragraph 9 of the Court Onboarding Packet!`;
          },
        },
      ];

      return {
        id: 'wing_library_sacrifice_ledger',
        wing: 'library',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: `Additional Cost Required: ${spell.name}`,
        body: `You unseal ${spell.name} in the Grand Library only to read the dread words: "As an additional cost to cast this spell..." Instantly, ${m1Name} hides behind a rolling ladder while ${m2Name} starts pointing frantically at the smallest minion in the room.`,
        choices: injectCommanderBonusChoice(state, spell, choices, { m1, m2 }),
      };
    },
  },
];
