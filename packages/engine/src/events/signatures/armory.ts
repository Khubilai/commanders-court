import { addMemory, addTempTrait } from '../../mutations.js';
import { clamp } from '../../utils.js';
import type { EventDefinition } from '../../types.js';
import {
  assignItemCustody,
  getCastleFlag,
  getSpellWing,
  makeFeaturedCardFromSpell,
  queueFollowUp,
  resolveEventCast,
  setCastleFlag,
  stressDeltaFor,
} from '../helpers.js';

export const ARMORY_SIGNATURE_EVENTS: EventDefinition[] = [
  {
    id: 'sig_skullclamp_wellness',
    wing: 'armory',
    source: 'spell',
    cooldown: 3,
    baseWeight: 20,
    spellNames: ['skullclamp', 'goblin bombardment', "ashnod's altar", 'village rites'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const clampVol = state.minions.find((m) => !m.sideboarded && m.role === 'clamp_volunteer');
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx, {
        preferArchetypes: ['fragile_one_toughness'],
        preferAbilities: ['death_trigger'],
      });
      const target = clampVol || m1;
      const tName = target ? target.name : m1Name;
      const wing = getSpellWing(spell);
      const charterNote = getCastleFlag(state, 'clamp_union_charter')
        ? ' (Even though you signed the Minion Safety Charter, card draw calls...)'
        : '';

      return {
        id: 'sig_skullclamp_wellness',
        wing,
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1: target,
        m2,
        headline: `Mandatory "${spell.name}" Wellness Check`,
        body: `You need card advantage—or value—right now, and ${spell.name} is sitting on the table humming ominously. ${tName} is inching slowly toward the exit while pretending to tie their shoelaces.${clampVol ? ' (They ARE your Designated Skullclamp Volunteer, after all.)' : ''}${charterNote}`,
        choices: [
          {
            label: `Put ${tName} in the contraption ("It builds character!")`,
            sub: `${tName} gets Skullclamped (+1/-1, -22 Opinion) & -24 memory, but you gain Main Character Aura!`,
            tags: ['cruel', 'greedy'],
            stressDelta: stressDeltaFor(cmdr, ['cruel', 'greedy']),
            run: () => {
              if (target) {
                addTempTrait(target, 'skullclamped', 3);
                addMemory(target, `Voluntold for ${spell.name}`, -24, 6);
                assignItemCustody(state, spell.name, target.id);
                queueFollowUp(state, {
                  eventId: 'chain_clamp_union_petition',
                  dueTurn: state.turn + 2,
                  spellId: spell.id,
                  m1Id: target.id,
                  m2Id: m2?.id,
                  payload: { originalM1Name: tName, originalM2Name: m2Name },
                });
              }
              addTempTrait(cmdr, 'inspiring_aura', 3);
              state.authority = clamp(state.authority + 7, 0, 100);
              return `"Don't worry, you'll draw us TWO whole cards!" you yell as ${tName} gets stuffed into the shiny metal headgear. The deck's HR department files a furious complaint.`;
            },
          },
          {
            label: `Wear it yourself to prove it's totally safe`,
            sub: `You get Skullclamped (3t), but EVERY minion respects the sheer commitment (+12 Opinion)!`,
            tags: ['bold', 'honest', 'humble'],
            stressDelta: stressDeltaFor(cmdr, ['bold', 'honest']),
            run: () => {
              addTempTrait(cmdr, 'skullclamped', 3);
              assignItemCustody(state, spell.name, cmdr.id);
              state.minions
                .filter((m) => !m.sideboarded)
                .forEach((m) => addMemory(m, `Wore ${spell.name} themselves!`, 12, 4));
              return `Your head is squeezed like a ripe melon and you can barely lift a spoon, yet ${tName} wipes away a tear of genuine admiration. "Now THAT'S leadership."`;
            },
          },
          {
            label: `Lock ${spell.name} in the closet and pretend we never drew it`,
            sub: `${tName} sighs in huge relief (+16 Opinion). Safe, sensible, -8 Stress.`,
            tags: ['cautious', 'generous'],
            stressDelta: stressDeltaFor(cmdr, ['cautious', 'generous']) - 8,
            run: () => {
              setCastleFlag(state, 'skullclamp_locked_away', true);
              if (target) addMemory(target, `Spared me from ${spell.name}`, 16, 5);
              queueFollowUp(state, {
                eventId: 'chain_library_heist',
                dueTurn: state.turn + 2,
                spellId: spell.id,
                m1Id: target?.id,
                m2Id: m2?.id,
                payload: { originalM1Name: tName, originalM2Name: m2Name },
              });
              return `${tName} immediately cancels their resignation letter. Card draw is temporary; minion trust is... also temporary, honestly, but nice to have.`;
            },
          },
        ],
      };
    },
  },
  {
    id: 'sig_greaves_zoomies',
    wing: 'armory',
    source: 'spell',
    cooldown: 3,
    baseWeight: 20,
    spellNames: ['lightning greaves', 'swiftfoot boots'],
    build: (ctx) => {
      const { state } = ctx;
      const spell = ctx.spell!;
      const cmdr = state.commander;
      const { m1, m2, m1Name, m2Name } = resolveEventCast(ctx);
      const quietNote = getCastleFlag(state, 'quiet_hours_enforced')
        ? ' (Right through your official Quiet Hours decree!)'
        : '';

      return {
        id: 'sig_greaves_zoomies',
        wing: 'armory',
        source: 'spell',
        featuredCard: makeFeaturedCardFromSpell(spell),
        spell,
        m1,
        m2,
        headline: 'The 3 AM Zoomies Incident',
        body: `${m1Name} raided the Armory for your ${spell.name} and has been sprinting laps up and down the Command Tower hallways at Mach 3 since midnight.${quietNote} ${m2Name} shows up at your door in pajamas demanding you confiscate the boots.`,
        choices: [
          {
            label: `Let ${m1Name} keep zooming—speed is power!`,
            sub: `${m1Name} gets Greaves Zoomies (+20 Opinion); ${m2Name} gets Tapped Out from no sleep (-16 Opinion).`,
            tags: ['chaotic', 'bold'],
            stressDelta: stressDeltaFor(cmdr, ['chaotic', 'bold']),
            run: () => {
              if (m1) {
                addTempTrait(m1, 'greaves_zoomies', 4);
                addMemory(m1, 'Let me keep the fast boots!', 20, 5);
                assignItemCustody(state, spell.name, m1.id);
                queueFollowUp(state, {
                  eventId: 'chain_unreturned_equipment_rental',
                  dueTurn: state.turn + 2,
                  spellId: spell.id,
                  m1Id: m1.id,
                  m2Id: m2?.id,
                  payload: { originalM1Name: m1Name, originalM2Name: m2Name },
                });
              }
              if (m2) {
                addTempTrait(m2, 'tapped_out', 2);
                addMemory(m2, 'Allowed 3 AM hallway sprinting', -16, 4);
              }
              return `CLANK-CLANK-CLANK goes the hallway. ${m1Name} breaks the sound barrier while ${m2Name} glares through dark eye bags.`;
            },
          },
          {
            label: `Confiscate the boots and enforce quiet hours`,
            sub: `${m2Name} thanks you (+16 Opinion); ${m1Name} pouts (-14 Opinion). Authority +4.`,
            tags: ['lawful', 'cautious'],
            stressDelta: stressDeltaFor(cmdr, ['lawful', 'cautious']),
            run: () => {
              setCastleFlag(state, 'quiet_hours_enforced', true);
              if (m2) addMemory(m2, 'Enforced quiet hours', 16, 4);
              if (m1) addMemory(m1, 'Took away my zoomie boots', -14, 4);
              state.authority = clamp(state.authority + 4, 0, 100);
              return `Peace returns to the fortress, though ${m1Name} spends the entire next morning stomping around in wooden clogs out of spite.`;
            },
          },
          {
            label: `Put on the ${spell.name} yourself and race ${m1Name} down the stairs`,
            sub: `You get Greaves Zoomies (4t)! Reckless/Chaotic minions love it, Stoic ones cringe.`,
            tags: ['chaotic', 'bold'],
            stressDelta: stressDeltaFor(cmdr, ['chaotic', 'bold']) - 10,
            run: () => {
              addTempTrait(cmdr, 'greaves_zoomies', 4);
              assignItemCustody(state, spell.name, cmdr.id);
              if (m1) addMemory(m1, 'Raced me in the hallway!', 18, 5);
              if (m2) addMemory(m2, 'Commander joined the 3 AM chaos', -10, 4);
              return `You shatter two priceless vases and achieve Shroud for three glorious seconds. Best cardio of your reign.`;
            },
          },
        ],
      };
    },
  },
];
