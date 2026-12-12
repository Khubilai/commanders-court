import { TRAITS } from './data/traits.js';
import { computeOpinion, getEffectiveStats } from './opinion.js';
import { addMemory, addTempTrait } from './mutations.js';
import { clamp } from './utils.js';
import type { Entity, EventChoice, GameState, SpellCard, SpellEvent } from './types.js';

export function pickMinionsForEvent(state: GameState, count = 2, preferHostile = false): Entity[] {
  const active = state.minions.filter(m => !m.sideboarded);
  if (active.length === 0) return [];
  const sorted = [...active].sort((a, b) => {
    const oa = computeOpinion(a, state.commander, state).score;
    const ob = computeOpinion(b, state.commander, state).score;
    return preferHostile ? oa - ob : (Math.random() - 0.5);
  });
  const picked: Entity[] = [];
  if (preferHostile && sorted.length > 0) {
    picked.push(sorted[0]);
    const rest = sorted.slice(1).sort(() => Math.random() - 0.5);
    while (picked.length < count && rest.length) { const next = rest.shift(); if (next) picked.push(next); }
  } else {
    const shuffled = [...active].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }
  return picked;
}

export function buildSpellEvent(state: GameState, spell: SpellCard): SpellEvent {
  const cmdr = state.commander;
  const cStats = getEffectiveStats(cmdr);
  const hasTrait = (t: string): boolean => cmdr.permTraits.includes(t) || cmdr.tempTraits.some(x => x.id === t);
  const [m1, m2] = pickMinionsForEvent(state, 2, Math.random() < 0.35);
  const m1Name = m1 ? m1.name : 'a wandering 1/1 Token';
  const m2Name = m2 ? m2.name : 'an unnamed Creature from the 99';
  const clampVol = state.minions.find(m => !m.sideboarded && m.role === 'clamp_volunteer');
  const spellKey = spell.name.toLowerCase();

  // Helper to evaluate stress tag match against commander traits
  const stressDeltaFor = (tags: string[] = []): number => {
    let delta = 0;
    for (const tid of cmdr.permTraits) {
      const t = TRAITS[tid];
      if (!t) continue;
      if (t.stressFit?.some(tag => tags.includes(tag))) delta -= 12;
      if (t.stressClash?.some(tag => tags.includes(tag))) delta += 16;
    }
    return delta;
  };

  // --- SIGNATURE HILARIOUS MTG SPELL EVENTS ---
  if (spellKey === 'sol ring') {
    return {
      spell, m1, m2,
      headline: 'The Turn-1 Sol Ring Custody Battle',
      body: `A blindingly shiny Sol Ring tumbles onto the castle courtyard. Before it even stops spinning, ${m1Name} and ${m2Name} dive across the cobblestones in a chaotic tug-of-war, both screaming that they "need the ramp more." The rest of the deck is staring at you to make a ruling.`,
      choices: [
        {
          label: `Confiscate the Sol Ring for yourself ("Commander Tax exempt!")`,
          sub: 'You become Drunk on Treasure (+1/+0), but both minions resent your power trip.',
          tags: ['greedy', 'ambitious'],
          stressDelta: stressDeltaFor(['greedy', 'ambitious']),
          run: () => {
            addTempTrait(cmdr, 'drunk_on_treasure', 3);
            if (m1) addMemory(m1, 'Yoinked Sol Ring from me', -18, 5);
            if (m2) addMemory(m2, 'Yoinked Sol Ring from me', -18, 5);
            state.authority = clamp(state.authority + 6, 0, 100);
            return `You slip the Sol Ring onto your own thumb and immediately radiate obnoxious Turn-1 energy. ${m1Name} mutters about "unfair mana curves" all afternoon.`;
          }
        },
        {
          label: `Award it to ${m1Name} as "Employee of the Turn"`,
          sub: `${m1Name} adores you (+26 Opinion), while ${m2Name} gets salty (-14 Opinion).`,
          tags: ['generous'],
          stressDelta: stressDeltaFor(['generous']),
          run: () => {
            if (m1) { addMemory(m1, 'Gifted me the Sol Ring!', 26, 6); addTempTrait(m1, 'drunk_on_treasure', 3); }
            if (m2) addMemory(m2, 'Gave Sol Ring to my rival', -14, 4);
            return `${m1Name} hoists the Sol Ring overhead like a championship belt while ${m2Name} kicks a pebble into the moat.`;
          }
        },
        {
          label: `Institute a strict timeshare spreadsheet`,
          sub: 'Fair, boring, and slightly annoying. Everyone calms down; Authority +4.',
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(['lawful', 'cautious']),
          run: () => {
            if (m1) addMemory(m1, 'Sol Ring timeshare', 6, 4);
            if (m2) addMemory(m2, 'Sol Ring timeshare', 6, 4);
            state.authority = clamp(state.authority + 4, 0, 100);
            return `Nobody loves the clipboard, yet nobody can argue with the laminated rotation calendar. Crisis averted.`;
          }
        },
        ...(hasTrait('chaotic') || hasTrait('scheming') || cStats.power.total <= 2 ? [{
          special: hasTrait('chaotic')
            ? 'Chaotic Trait'
            : hasTrait('scheming')
              ? 'Scheming Trait'
              : `Sneaky ${cStats.power.total}/${cStats.toughness.total}`,
          label: `Swap it with a painted curtain ring and pocket the real Sol Ring`,
          sub: 'Peak court intrigue! Gain Hexproof Ego (+0/+2), +8 Authority, and nobody notices (mostly).',
          tags: ['scheming', 'chaotic'],
          stressDelta: stressDeltaFor(['scheming', 'chaotic']),
          run: () => {
            addTempTrait(cmdr, 'hexproof_ego', 3);
            state.authority = clamp(state.authority + 8, 0, 100);
            if (m1) addMemory(m1, 'Got a "Sol Ring" (curtain ring)', 12, 4);
            return `${m1Name} proudly wears a brass shower-curtain ring for three turns before wondering why it only produces lint.`;
          }
        }] : [])
      ]
    };
  }

  if (spellKey === 'rhystic study' || spellKey === 'mystic remora' || spellKey === 'smothering tithe') {
    const isTithe = spellKey === 'smothering tithe';
    const taxPip = isTithe ? '{2}' : '{1}';
    const taxText = `pay the ${taxPip}`;
    return {
      spell, m1, m2,
      headline: `"Do You Pay the ${taxPip}?"`,
      body: `Ever since ${spell.name} entered the courtyard, the entire fortress has descended into passive-aggressive taxation. ${m1Name} just sneezed in the hallway and someone immediately yelled, "DO YOU PAY THE ${taxPip}?!" Morale is hanging by a thread.`,
      choices: [
        {
          label: `Enforce the tax ruthlessly on every single minion`,
          sub: `You gain Asking "Pay the {1}?" (-18 General Opinion), +10 Authority, pure tax energy.`,
          tags: ['greedy', 'cruel'],
          stressDelta: stressDeltaFor(['greedy', 'cruel']),
          run: () => {
            addTempTrait(cmdr, 'rhystic_cursed', 4);
            state.authority = clamp(state.authority + 10, 0, 100);
            return `You follow ${m1Name} all the way to the cafeteria tapping a clipboard. "Oh, getting soup? Do you ${taxText}?" Everyone despises you, yet your vaults overflow.`;
          }
        },
        {
          label: `Declare a "Tax-Free Taco Tuesday" for the 99`,
          sub: `All minions gain +10 Opinion memory. You lose 6 Authority, -10 Stress.`,
          tags: ['generous'],
          stressDelta: stressDeltaFor(['generous']) - 10,
          run: () => {
            state.minions.filter(m => !m.sideboarded).forEach(m => addMemory(m, 'Tax-Free Taco Tuesday', 10, 4));
            state.authority = clamp(state.authority - 6, 0, 100);
            return `Cheers erupt across the Command Tower! Even the grumpiest minions pause their plots to grab extra salsa.`;
          }
        },
        {
          label: `Make ${m1Name} the official Tax Collector so everyone hates THEM instead`,
          sub: `${m1Name} gets Asking "Pay the 1?" & -15 Opinion of you, but you dodge the blame.`,
          tags: ['scheming'],
          stressDelta: stressDeltaFor(['scheming']),
          run: () => {
            if (m1) { addTempTrait(m1, 'rhystic_cursed', 4); addMemory(m1, 'Made me the hated tax collector', -15, 5); }
            state.authority = clamp(state.authority + 4, 0, 100);
            return `Brilliant delegation. Now ${m1Name} is the one getting pelted with bread rolls at dinner while you sip tea peacefully.`;
          }
        }
      ]
    };
  }

  if (spellKey === 'skullclamp' || spellKey === 'goblin bombardment' || spellKey === 'ashnod\'s altar' || spellKey === 'village rites') {
    const target = clampVol || m1;
    const tName = target ? target.name : m1Name;
    return {
      spell, m1: target, m2,
      headline: `Mandatory "${spell.name}" Wellness Check`,
      body: `You need card advantage—or value—right now, and ${spell.name} is sitting on the table humming ominously. ${tName} is inching slowly toward the exit while pretending to tie their shoelaces.${clampVol ? ' (They ARE your Designated Skullclamp Volunteer, after all.)' : ''}`,
      choices: [
        {
          label: `Put ${tName} in the contraption ("It builds character!")`,
          sub: `${tName} gets Skullclamped (+1/-1, -22 Opinion) & -24 memory, but you gain Main Character Aura!`,
          tags: ['cruel', 'greedy'],
          stressDelta: stressDeltaFor(['cruel', 'greedy']),
          run: () => {
            if (target) {
              addTempTrait(target, 'skullclamped', 3);
              addMemory(target, `Voluntold for ${spell.name}`, -24, 6);
            }
            addTempTrait(cmdr, 'inspiring_aura', 3);
            state.authority = clamp(state.authority + 7, 0, 100);
            return `"Don't worry, you'll draw us TWO whole cards!" you yell as ${tName} gets stuffed into the shiny metal headgear. The deck's HR department files a furious complaint.`;
          }
        },
        {
          label: `Wear it yourself to prove it's totally safe`,
          sub: `You get Skullclamped (3t), but EVERY minion respects the sheer commitment (+12 Opinion)!`,
          tags: ['bold', 'honest', 'humble'],
          stressDelta: stressDeltaFor(['bold', 'honest']),
          run: () => {
            addTempTrait(cmdr, 'skullclamped', 3);
            state.minions.filter(m => !m.sideboarded).forEach(m => addMemory(m, `Wore ${spell.name} themselves!`, 12, 4));
            return `Your head is squeezed like a ripe melon and you can barely lift a spoon, yet ${tName} wipes away a tear of genuine admiration. "Now THAT'S leadership."`;
          }
        },
        {
          label: `Lock ${spell.name} in the closet and pretend we never drew it`,
          sub: `${tName} sighs in huge relief (+16 Opinion). Safe, sensible, -8 Stress.`,
          tags: ['cautious', 'generous'],
          stressDelta: stressDeltaFor(['cautious', 'generous']) - 8,
          run: () => {
            if (target) addMemory(target, `Spared me from ${spell.name}`, 16, 5);
            return `${tName} immediately cancels their resignation letter. Card draw is temporary; minion trust is... also temporary, honestly, but nice to have.`;
          }
        }
      ]
    };
  }

  if (spellKey === 'swords to plowshares' || spellKey === 'path to exile') {
    return {
      spell, m1, m2,
      headline: 'The Turnip Farm Retirement Package',
      body: `A glowing white scroll arrives offering ${m1Name} an all-expenses-paid retirement to a peaceful sunlit turnip farm in Exile. ${m1Name} is already packing a straw hat and humming happily.`,
      choices: [
        {
          label: `Tear up the scroll ("Nobody retires from this deck!")`,
          sub: `${m1Name} loses their dream vacation (-22 Opinion), Authority +6.`,
          tags: ['ambitious', 'cruel'],
          stressDelta: stressDeltaFor(['ambitious', 'cruel']),
          run: () => {
            if (m1) { addMemory(m1, 'Ruined my turnip farm retirement', -22, 5); addTempTrait(m1, 'goaded', 2); }
            state.authority = clamp(state.authority + 6, 0, 100);
            return `You snatch the straw hat right off ${m1Name}'s head. "We have three opponents left! You can farm turnips in the off-season!"`;
          }
        },
        {
          label: `Give ${m1Name} a paid weekend off at the farm`,
          sub: `${m1Name} becomes Unbothered & Vibing (+22 Opinion). You gain Mana-Screwed (2t) covering their shift.`,
          tags: ['generous', 'honest'],
          stressDelta: stressDeltaFor(['generous', 'honest']),
          run: () => {
            if (m1) { addTempTrait(m1, 'vibing', 4); addMemory(m1, 'Approved my turnip PTO', 22, 6); }
            addTempTrait(cmdr, 'tapped_out', 2);
            return `${m1Name} returns tanned, glowing, and carrying a basket of artisanal turnips. Worth the backache.`;
          }
        },
        {
          label: `Redirect the spell at ${m2Name} instead—surprise vacation!`,
          sub: `${m2Name} gets Tapped Out & confused (-12 Opinion); ${m1Name} laughs (+14 Opinion).`,
          tags: ['chaotic', 'scheming'],
          stressDelta: stressDeltaFor(['chaotic', 'scheming']),
          run: () => {
            if (m2) { addTempTrait(m2, 'tapped_out', 2); addMemory(m2, 'Exiled to a farm by mistake', -12, 4); }
            if (m1) addMemory(m1, 'Pranked a rival with exile', 14, 4);
            return `${m2Name} blinks and suddenly finds themselves holding a hoe next to a confused goat. Nobody knows how you forged the paperwork that fast.`;
          }
        }
      ]
    };
  }

  if (spellKey === 'blasphemous act' || spellKey === 'wrath of god' || spellKey === 'damnation' || spellKey === 'farewell' || spellKey === 'toxic deluge' || spellKey === 'cyclonic rift') {
    return {
      spell, m1, m2,
      headline: `Boardwipe Drill: ${spell.name}!`,
      body: `Sirens blare across the battlefield—${spell.name} is hovering on the stack! ${m1Name} is diving behind a sofa cushion, ${m2Name} is frantically stuffing snacks into a go-bag, and everyone is yelling at YOU to do something.`,
      choices: [
        {
          label: `Hold the line and shield the minions personally`,
          sub: `You get Mildly On Fire (2t), but ALL minions gain +14 Opinion! Authority +8.`,
          tags: ['bold', 'loyal', 'generous'],
          stressDelta: stressDeltaFor(['bold', 'loyal']),
          run: () => {
            addTempTrait(cmdr, 'on_fire', 2);
            state.authority = clamp(state.authority + 8, 0, 100);
            state.minions.filter(m => !m.sideboarded).forEach(m => addMemory(m, `Shielded us from ${spell.name}!`, 14, 5));
            return `Your eyebrows are completely singed off, yet the entire 99 erupts into applause. Even the cynics admit that was badass.`;
          }
        },
        {
          label: `Dive into the Command Zone bunker first and lock the hatch`,
          sub: `You gain Boardwipe Paranoid (4t). Minions are furious (-14 Opinion across the board), Authority -10.`,
          tags: ['cautious', 'scheming'],
          stressDelta: stressDeltaFor(['cautious', 'scheming']),
          run: () => {
            addTempTrait(cmdr, 'boardwipe_paranoid', 4);
            state.authority = clamp(state.authority - 10, 0, 100);
            state.minions.filter(m => !m.sideboarded).forEach(m => addMemory(m, 'Left us outside during a boardwipe', -14, 5));
            return `Safe and dry inside the bunker! Unfortunately, ${m1Name} pressed their nose against the peephole and saw you eating crackers while it rained fire.`;
          }
        },
        {
          label: `Yell "IT'S JUST A DRILL!" and hand out panic whistles`,
          sub: `A few minions get Tapped Out from adrenaline, Authority +2, +8 Stress.`,
          tags: ['chaotic', 'lawful'],
          stressDelta: stressDeltaFor(['chaotic']) + 8,
          run: () => {
            if (m1) { addTempTrait(m1, 'tapped_out', 2); addMemory(m1, 'False-alarm boardwipe drill', -8, 4); }
            state.authority = clamp(state.authority + 2, 0, 100);
            return `False alarm! ${m1Name} faints sideways onto the rug while ${m2Name} blows their new plastic whistle directly into your ear.`;
          }
        }
      ]
    };
  }

  if (spellKey === 'lightning greaves' || spellKey === 'swiftfoot boots') {
    return {
      spell, m1, m2,
      headline: 'The 3 AM Zoomies Incident',
      body: `${m1Name} found your ${spell.name} and has been sprinting laps up and down the Command Tower hallways at Mach 3 since midnight. ${m2Name} shows up at your door in pajamas demanding you confiscate the boots.`,
      choices: [
        {
          label: `Let ${m1Name} keep zooming—speed is power!`,
          sub: `${m1Name} gets Greaves Zoomies (+20 Opinion); ${m2Name} gets Tapped Out from no sleep (-16 Opinion).`,
          tags: ['chaotic', 'bold'],
          stressDelta: stressDeltaFor(['chaotic', 'bold']),
          run: () => {
            if (m1) { addTempTrait(m1, 'greaves_zoomies', 4); addMemory(m1, 'Let me keep the fast boots!', 20, 5); }
            if (m2) { addTempTrait(m2, 'tapped_out', 2); addMemory(m2, 'Allowed 3 AM hallway sprinting', -16, 4); }
            return `CLANK-CLANK-CLANK goes the hallway. ${m1Name} breaks the sound barrier while ${m2Name} glares through dark eye bags.`;
          }
        },
        {
          label: `Confiscate the boots and enforce quiet hours`,
          sub: `${m2Name} thanks you (+16 Opinion); ${m1Name} pouts (-14 Opinion). Authority +4.`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(['lawful', 'cautious']),
          run: () => {
            if (m2) addMemory(m2, 'Enforced quiet hours', 16, 4);
            if (m1) addMemory(m1, 'Took away my zoomie boots', -14, 4);
            state.authority = clamp(state.authority + 4, 0, 100);
            return `Peace returns to the fortress, though ${m1Name} spends the entire next morning stomping around in wooden clogs out of spite.`;
          }
        },
        {
          label: `Put on the ${spell.name} yourself and race ${m1Name} down the stairs`,
          sub: `You get Greaves Zoomies (4t)! Reckless/Chaotic minions love it, Stoic ones cringe.`,
          tags: ['chaotic', 'bold'],
          stressDelta: stressDeltaFor(['chaotic', 'bold']) - 10,
          run: () => {
            addTempTrait(cmdr, 'greaves_zoomies', 4);
            if (m1) addMemory(m1, 'Raced me in the hallway!', 18, 5);
            if (m2) addMemory(m2, 'Commander joined the 3 AM chaos', -10, 4);
            return `You shatter two priceless vases and achieve Shroud for three glorious seconds. Best cardio of your reign.`;
          }
        }
      ]
    };
  }

  if (spellKey === 'oko, thief of crowns' || spellKey === 'beast within' || spellKey === 'generous gift') {
    const form = spellKey.includes('oko') ? '3/3 Elk' : (spellKey.includes('gift') ? '3/3 Elephant' : '3/3 Beast');
    return {
      spell, m1, m2,
      headline: `Surprise! Someone's a ${form}!`,
      body: `A stray shimmer of ${spell.name} ricochets off a chandelier and hits ${m1Name} dead center. With a polite *poof*, ${m1Name} loses all their text box abilities and is now a bewildered ${form} staring at their own hooves.`,
      choices: [
        {
          label: `Pretend not to notice and compliment their "new haircut"`,
          sub: `${m1Name} becomes a 3/3 Elk (3t) and is deeply offended (-14 Opinion), but everyone else laughs.`,
          tags: ['chaotic', 'scheming'],
          stressDelta: stressDeltaFor(['chaotic', 'scheming']),
          run: () => {
            if (m1) { addTempTrait(m1, 'turned_into_elk', 3); addMemory(m1, 'Mocked my Elk transformation', -14, 4); }
            if (m2) addMemory(m2, 'Hilarious Elk joke', 10, 3);
            return `"Honestly, antlers really frame your face," you say. ${m1Name} responds by aggressively headbutting a potted fern.`;
          }
        },
        {
          label: `Spend your afternoon researching a counter-spell`,
          sub: `You get Tapped Out (2t), but save ${m1Name} (+24 Opinion) and gain +5 Authority.`,
          tags: ['generous', 'loyal'],
          stressDelta: stressDeltaFor(['generous', 'loyal']),
          run: () => {
            addTempTrait(cmdr, 'tapped_out', 2);
            if (m1) addMemory(m1, 'Un-Elked me right away!', 24, 6);
            state.authority = clamp(state.authority + 5, 0, 100);
            return `Three dusty grimoires later, ${m1Name} pops back to normal—still mysteriously craving clover, yet eternally grateful.`;
          }
        },
        {
          label: `Feed them apples and enter them in the county fair`,
          sub: `${m1Name} becomes a 3/3 Elk (3t) AND Unbothered & Vibing (3t). Weirdly wholesome!`,
          tags: ['generous', 'chaotic'],
          stressDelta: stressDeltaFor(['generous', 'chaotic']) - 8,
          run: () => {
            if (m1) { addTempTrait(m1, 'turned_into_elk', 3); addTempTrait(m1, 'vibing', 3); addMemory(m1, 'Won blue ribbon as an Elk', 12, 4); }
            return `Turns out ${m1Name} enjoys having zero responsibilities and unlimited Honeycrisp apples. They win First Place!`;
          }
        }
      ]
    };
  }

  if (spellKey === 'doubling season' || spellKey === 'parallel lives' || spellKey === 'anointed procession' || spellKey === 'chatterstorm' || spellKey === 'krenko\'s command') {
    return {
      spell, m1, m2,
      headline: 'The Great Token Overcrowding Crisis',
      body: `${spell.name} triggered twice by accident and now the Command Tower is waist-deep in tiny chattering tokens. ${m1Name} cannot reach the coffee pot without stepping over forty-seven clones, and the fire marshal is furious.`,
      choices: [
        {
          label: `Put the tokens to work building a glorious pillow fort`,
          sub: `Everyone gets Unbothered & Vibing vibes (+10 Deck Opinion), -12 Stress!`,
          tags: ['chaotic', 'generous'],
          stressDelta: stressDeltaFor(['chaotic', 'generous']) - 12,
          run: () => {
            if (m1) addTempTrait(m1, 'vibing', 3);
            state.minions.filter(m => !m.sideboarded).forEach(m => addMemory(m, 'Epic Token Pillow Fort', 10, 4));
            return `Productivity drops to zero, morale skyrockets to infinity. Even ${m2Name} admits the velvet blanket battlements are structurally sound.`;
          }
        },
        {
          label: `Form an elite, over-disciplined Token Marching Band`,
          sub: `Authority +10, you gain Combo Monologuing (2t) while shouting formations.`,
          tags: ['lawful', 'ambitious'],
          stressDelta: stressDeltaFor(['lawful', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            addTempTrait(cmdr, 'monologuing', 2);
            if (m1) addMemory(m1, 'Token marching drills at dawn', -8, 3);
            return `Seventy-six trombones shake the battlements. The neighbors immediately threaten to play a Wrath of God.`;
          }
        },
        {
          label: `Let ${m2Name} "handle" the surplus tokens (don't ask how)`,
          sub: `${m2Name} gets Drunk on Treasure (+16 Opinion); Sadistic/Greedy minions nod approvingly.`,
          tags: ['scheming', 'greedy'],
          stressDelta: stressDeltaFor(['scheming', 'greedy']),
          run: () => {
            if (m2) { addTempTrait(m2, 'drunk_on_treasure', 3); addMemory(m2, 'Trusted me with surplus tokens', 16, 5); }
            if (m1) addMemory(m1, 'Suspiciously empty hallway', -6, 3);
            return `By dinner, the hallway is spotless and ${m2Name} is wearing a brand-new velvet coat. Nobody asks follow-up questions.`;
          }
        }
      ]
    };
  }

  if (spellKey === 'demonic tutor' || spellKey === 'vampiric tutor' || spellKey === 'black market connections') {
    return {
      spell, m1, m2,
      headline: `Shady Back-Alley Deal: ${spell.name}`,
      body: `A slick demon in a pinstripe suit materializes behind the bookshelf, offering you the EXACT solution to all your problems via ${spell.name}. The catch? They want embarrassing childhood gossip about ${m1Name}—or a chunk of your sanity.`,
      choices: [
        {
          label: `Sell out ${m1Name}'s embarrassing diary for pure power`,
          sub: `You gain Main Character Aura (+10 Authority), ${m1Name} holds a bitter grudge (-28 Opinion).`,
          tags: ['scheming', 'cruel', 'ambitious'],
          stressDelta: stressDeltaFor(['scheming', 'cruel', 'ambitious']),
          run: () => {
            addTempTrait(cmdr, 'inspiring_aura', 3);
            state.authority = clamp(state.authority + 10, 0, 100);
            if (m1) addMemory(m1, 'Sold my diary to a demon!', -28, 6);
            return `The demon cackles while reading ${m1Name}'s teenage poetry aloud. You got your combo piece, though ${m1Name} is now sharpening a spoon.`;
          }
        },
        {
          label: `Pay the life/stress cost yourself and protect your minion`,
          sub: `+16 Stress, but ${m1Name} is deeply touched (+22 Opinion) and Authority +5.`,
          tags: ['loyal', 'honest'],
          stressDelta: stressDeltaFor(['loyal', 'honest']) + 16,
          run: () => {
            if (m1) addMemory(m1, 'Refused to sell me out to a demon', 22, 6);
            state.authority = clamp(state.authority + 5, 0, 100);
            return `You sign in your own metaphorical migraine blood. ${m1Name} salutes sharply: "If anyone ever casts Swords to Plowshares at you, I'm jumping in front."`;
          }
        },
        {
          label: `Haggle the demon into taking your junk commons instead`,
          sub: `Power / Toughness bluff! Success = Drunk on Treasure & +8 Authority; Failure = Mana-Screwed.`,
          tags: ['greedy', 'bold'],
          stressDelta: stressDeltaFor(['greedy', 'bold']),
          run: () => {
            const traitBonus = hasTrait('greedy') || hasTrait('scheming') ? 2 : 0;
            const roll = Math.max(cStats.power.total, cStats.toughness.total) + traitBonus + Math.floor(Math.random() * 5);
            if (roll >= 7) {
              addTempTrait(cmdr, 'drunk_on_treasure', 3);
              state.authority = clamp(state.authority + 8, 0, 100);
              return `You somehow convince an ancient pit lord that three bent foil commons are "vintage collectibles." Legend!`;
            } else {
              addTempTrait(cmdr, 'mana_screwed', 3);
              return `The demon reads the fine print, laughs in your face, and replaces your next three draws with tapped Guildgates.`;
            }
          }
        }
      ]
    };
  }

  if (spellKey === 'counterspell' || spellKey === 'fierce guardianship' || spellKey === 'arcane denial' || spellKey === 'deflecting swat') {
    return {
      spell, m1, m2,
      headline: `The Smug "${spell.name}" Finger Wag`,
      body: `${m1Name} spent twenty minutes preparing a passionate presentation for the weekly deck meeting. Right as they reached their big climax, someone casually held up two fingers and whispered, "${spell.name}." The room goes dead silent.`,
      choices: [
        {
          label: `Back up the counter—rules are rules!`,
          sub: `You gain Hexproof Ego (3t), Authority +6, ${m1Name} fumes (-20 Opinion).`,
          tags: ['lawful', 'ambitious'],
          stressDelta: stressDeltaFor(['lawful', 'ambitious']),
          run: () => {
            addTempTrait(cmdr, 'hexproof_ego', 3);
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m1) { addMemory(m1, 'Countered my big speech', -20, 5); addTempTrait(m1, 'goaded', 2); }
            return `"Nothing personal, ${m1Name}, it just didn't resolve." ${m1Name} aggressively crumples their cue cards.`;
          }
        },
        {
          label: `Let ${m1Name} finish their speech and applaud loudly`,
          sub: `${m1Name} beams (+20 Opinion), -8 Stress, Authority -3.`,
          tags: ['generous', 'honest'],
          stressDelta: stressDeltaFor(['generous', 'honest']) - 8,
          run: () => {
            if (m1) { addMemory(m1, 'Let my big moment resolve!', 20, 5); addTempTrait(m1, 'vibing', 3); }
            state.authority = clamp(state.authority - 3, 0, 100);
            return `It turns out the presentation was 40 slides about why the castle needs a better toaster, and honestly? Solid points.`;
          }
        },
        {
          label: `Interrupt BOTH of them to explain your own 7-card combo`,
          sub: `You gain Combo Monologuing (3t, -14 General Opinion) and +4 Authority.`,
          tags: ['chaotic', 'ambitious'],
          stressDelta: stressDeltaFor(['chaotic', 'ambitious']),
          run: () => {
            addTempTrait(cmdr, 'monologuing', 3);
            state.authority = clamp(state.authority + 4, 0, 100);
            return `"Wait, wait, before that resolves—if I hold priority and tap THIS..." Three minions visibly dissociate.`;
          }
        }
      ]
    };
  }

  if (spellKey === 'command tower' || spellKey === 'reliquary tower' || spell.cat === 'land') {
    return {
      spell, m1, m2,
      headline: `Real Estate Drama at ${spell.name}`,
      body: `The deck's Homeowners Association has convened an emergency meeting regarding ${spell.name}. ${m1Name} insists the mana plumbing is leaking into their bunk, while ${m2Name} wants to install an unauthorized hot tub on the roof.`,
      choices: [
        {
          label: `Approve ${m2Name}'s rooftop mana hot tub`,
          sub: `${m2Name} is ecstatic (+22 Opinion) & Vibing; ${m1Name} mutters (-12 Opinion).`,
          tags: ['chaotic', 'generous'],
          stressDelta: stressDeltaFor(['chaotic', 'generous']) - 8,
          run: () => {
            if (m2) { addMemory(m2, 'Approved the rooftop hot tub!', 22, 5); addTempTrait(m2, 'vibing', 3); }
            if (m1) addMemory(m1, 'Ignored my plumbing complaint', -12, 4);
            return `The bubbles glow faint five-color mana and ${m2Name} hosts the party of the century. The ceiling downstairs drips slightly, which adds ambiance.`;
          }
        },
        {
          label: `Fix ${m1Name}'s mana plumbing and deny the hot tub`,
          sub: `${m1Name} appreciates it (+18 Opinion); ${m2Name} sulks (-12 Opinion). Authority +5.`,
          tags: ['lawful', 'cautious'],
          stressDelta: stressDeltaFor(['lawful', 'cautious']),
          run: () => {
            if (m1) addMemory(m1, 'Fixed my mana plumbing!', 18, 5);
            if (m2) addMemory(m2, 'Vetoed my hot tub dreams', -12, 4);
            state.authority = clamp(state.authority + 5, 0, 100);
            return `Sensible infrastructure wins the day. ${m1Name} sends you a polite thank-you note written on an unused basic land.`;
          }
        },
        {
          label: `Tap ${spell.name} for mana and ignore the HOA entirely`,
          sub: `You get Mana-Flooded (3t, +0/+1), Authority -4, zero effort spent.`,
          tags: ['greedy', 'bold'],
          stressDelta: stressDeltaFor(['greedy']) - 6,
          run: () => {
            addTempTrait(cmdr, 'mana_flooded', 3);
            state.authority = clamp(state.authority - 4, 0, 100);
            return `You put on noise-canceling headphones and harvest pure mana while the HOA argues about fence heights for three hours.`;
          }
        }
      ]
    };
  }

  // --- PROCEDURAL SPELL ARCHETYPE EVENTS (HANDLES EVERY CARD IN MAGIC!) ---
  const archetype = spell.cat || 'sorcery';
  const templates: Record<string, () => { headline: string; body: string; choices: EventChoice[] }> = {
    instant: () => ({
      headline: `Sudden Stack Crisis: ${spell.name}!`,
      body: `Out of nowhere, ${spell.name} flashes onto the stack mid-breakfast! ${m1Name} drops their toast in slow motion while ${m2Name} yells, "IN RESPONSE, I DO SOMETHING EQUALLY ILL-ADVISED!" All eyes snap to you for priority.`,
      choices: [
        {
          label: `Seize priority and resolve ${spell.name} with flair`,
          sub: `Power / Toughness test. Impress the court (+Authority & Aura) or fizzle spectacularly!`,
          tags: ['bold', 'chaotic'],
          stressDelta: stressDeltaFor(['bold', 'chaotic']),
          run: () => {
            const score = Math.max(cStats.power.total, cStats.toughness.total) + Math.floor(Math.random() * 5);
            if (score >= 6) {
              addTempTrait(cmdr, 'inspiring_aura', 3);
              state.authority = clamp(state.authority + 7, 0, 100);
              if (m1) addMemory(m1, `Handled ${spell.name} like a pro`, 14, 4);
              return `You catch ${m1Name}'s toast mid-air, resolve ${spell.name} cleanly, and strike a pose. The 99 gives it a 9.5/10.`;
            } else {
              addTempTrait(cmdr, 'summoning_sick', 2);
              state.authority = clamp(state.authority - 4, 0, 100);
              return `You misread the timing rules and accidentally target your own teacup. ${m2Name} tries—and fails—not to giggle.`;
            }
          }
        },
        {
          label: `Let ${m1Name} handle the stack trigger`,
          sub: `${m1Name} feels trusted (+18 Opinion), though they might get Tapped Out.`,
          tags: ['generous', 'humble'],
          stressDelta: stressDeltaFor(['generous', 'humble']) - 6,
          run: () => {
            if (m1) { addMemory(m1, `Trusted me with ${spell.name}`, 18, 5); addTempTrait(m1, 'tapped_out', 2); }
            return `${m1Name} heroically dives across the table to resolve ${spell.name}, landing sideways on the carpet with a proud thumbs-up.`;
          }
        },
        {
          label: `Blame ${m2Name} for messing up the stack`,
          sub: `Save face (+5 Authority), but ${m2Name} gets grumpy (-16 Opinion).`,
          tags: ['scheming', 'ambitious'],
          stressDelta: stressDeltaFor(['scheming', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m2) addMemory(m2, `Blamed me for ${spell.name}`, -16, 5);
            if (m1) addMemory(m1, 'Deflected blame onto my rival', 8, 3);
            return `"Honestly, ${m2Name}, read the Comprehensive Rules!" ${m2Name} fumes while frantically flipping through a 300-page PDF.`;
          }
        }
      ]
    }),
    sorcery: () => ({
      headline: `Grand Ritual: The Casting of ${spell.name}`,
      body: `You announce a formal Sorcery-speed casting of ${spell.name}. ${m1Name} brought ceremonial snacks, ${m2Name} is complaining that this could have been an email, and arcane sparks are licking the curtains.`,
      choices: [
        {
          label: `Pour extra mana into ${spell.name} for maximum spectacle`,
          sub: `Authority +8, ${m1Name} cheers (+14 Opinion), but you risk Mildly On Fire or Mana-Flooded.`,
          tags: ['bold', 'chaotic'],
          stressDelta: stressDeltaFor(['bold', 'chaotic']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            if (m1) addMemory(m1, `Spectacular ${spell.name} ritual!`, 14, 4);
            addTempTrait(cmdr, Math.random() < 0.5 ? 'mana_flooded' : 'on_fire', 2);
            return `Pyrotechnics blast through the skylight! The ritual succeeds gloriously, though the drapes are now smoldering.`;
          }
        },
        {
          label: `Turn the casting into a relaxed team-building picnic`,
          sub: `Everyone gets +8 Opinion memory and you lose 12 Stress. Authority -3.`,
          tags: ['generous', 'cautious'],
          stressDelta: stressDeltaFor(['generous']) - 12,
          run: () => {
            state.minions.filter(m => !m.sideboarded).forEach(m => addMemory(m, `${spell.name} picnic`, 8, 4));
            state.authority = clamp(state.authority - 3, 0, 100);
            return `Who knew ${spell.name} paired so nicely with cucumber sandwiches? Even ${m2Name} stays for seconds.`;
          }
        },
        {
          label: `Demand ${m2Name} do all the mana-channelling grunt work`,
          sub: `${m2Name} becomes Overworked (-16 Opinion), Authority +6, you stay fresh!`,
          tags: ['greedy', 'cruel'],
          stressDelta: stressDeltaFor(['greedy', 'cruel']),
          run: () => {
            state.authority = clamp(state.authority + 6, 0, 100);
            if (m2) { addTempTrait(m2, 'overworked', 3); addMemory(m2, `Made me channel ${spell.name} alone`, -16, 5); }
            return `You supervise from a velvet recliner while ${m2Name} sweats buckets carrying the whole mana curve on their back.`;
          }
        }
      ]
    }),
    artifact: () => ({
      headline: `Who Touched ${spell.name}?!`,
      body: `Your prized artifact ${spell.name} is making a rhythmic *clunk-whirrr-beep* noise it definitely didn't make yesterday. ${m1Name} is holding a suspicious wrench behind their back, while ${m2Name} offers to "fix it by hitting it with a rock."`,
      choices: [
        {
          label: `Let ${m2Name} whack ${spell.name} with a rock (percussive maintenance)`,
          sub: `Power/Chaos gamble! Either boosts Authority +9 or causes chaos for ${m2Name}.`,
          tags: ['chaotic', 'bold'],
          stressDelta: stressDeltaFor(['chaotic', 'bold']),
          run: () => {
            if (Math.random() < 0.6) {
              state.authority = clamp(state.authority + 9, 0, 100);
              if (m2) { addMemory(m2, `My rock fixed ${spell.name}!`, 20, 5); addTempTrait(m2, 'vibing', 3); }
              return `*BONK.* The artifact purrs like a kitten and spits out two extra mana! ${m2Name} smirks triumphantly.`;
            } else {
              if (m2) { addTempTrait(m2, 'on_fire', 2); addMemory(m2, `${spell.name} exploded on me`, -10, 4); }
              return `*KABOOM!* Sparks shower the room. ${m2Name}'s eyebrows are gone, and ${m1Name} yells "I TOLD YOU SO!"`;
            }
          }
        },
        {
          label: `Forgive ${m1Name} and tinker with ${spell.name} together`,
          sub: `${m1Name} warms up to you (+18 Opinion), you lose 8 Stress.`,
          tags: ['generous', 'honest'],
          stressDelta: stressDeltaFor(['generous', 'honest']) - 8,
          run: () => {
            if (m1) addMemory(m1, `Fixed ${spell.name} together`, 18, 5);
            return `Turns out ${m1Name} just dropped a pretzel inside the gears. Bonding over artifact repair feels weirdly cozy.`;
          }
        },
        {
          label: `Charge both of them a "Relic Maintenance Fee"`,
          sub: `You get Drunk on Treasure (3t), Authority +5, both minions grumble (-12 Opinion).`,
          tags: ['greedy', 'lawful'],
          stressDelta: stressDeltaFor(['greedy', 'lawful']),
          run: () => {
            addTempTrait(cmdr, 'drunk_on_treasure', 3);
            state.authority = clamp(state.authority + 5, 0, 100);
            if (m1) addMemory(m1, 'Charged me an artifact fine', -12, 4);
            if (m2) addMemory(m2, 'Charged me an artifact fine', -12, 4);
            return `You slap an invoice on both of their foreheads. The treasury is richer; the breakroom gossip is spicier.`;
          }
        }
      ]
    }),
    enchantment: () => ({
      headline: `Living Under ${spell.name}`,
      body: `The lingering magic of ${spell.name} has been humming through the castle walls all week. ${m1Name} swears it's giving them uncanny powers, while ${m2Name} complains it makes all the soup taste faintly like static electricity.`,
      choices: [
        {
          label: `Crank ${spell.name} up to eleven!`,
          sub: `Authority +8, ${m1Name} gets Main Character Aura (+16 Opinion), ${m2Name} hates it (-16 Opinion).`,
          tags: ['bold', 'ambitious'],
          stressDelta: stressDeltaFor(['bold', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 8, 0, 100);
            if (m1) { addTempTrait(m1, 'inspiring_aura', 3); addMemory(m1, `Boosted ${spell.name}!`, 16, 5); }
            if (m2) addMemory(m2, 'Static-flavored soup', -16, 4);
            return `The chandelier floats six inches off the ceiling. ${m1Name} feels invincible while ${m2Name}'s hair stands straight up.`;
          }
        },
        {
          label: `Dial back the enchantment so everyone can sleep`,
          sub: `${m2Name} is grateful (+18 Opinion), Stress -10, Authority -2.`,
          tags: ['cautious', 'generous'],
          stressDelta: stressDeltaFor(['cautious', 'generous']) - 10,
          run: () => {
            if (m2) { addMemory(m2, `Toned down ${spell.name}`, 18, 5); addTempTrait(m2, 'vibing', 3); }
            state.authority = clamp(state.authority - 2, 0, 100);
            return `The humming fades to a soothing lo-fi crackle. Soup tastes normal again, and everyone sleeps a full eight hours.`;
          }
        },
        {
          label: `Deliver a 45-minute lecture on how ${spell.name} synergizes with the deck`,
          sub: `You gain Combo Monologuing (3t) and +6 Authority.`,
          tags: ['lawful'],
          stressDelta: stressDeltaFor(['lawful']),
          run: () => {
            addTempTrait(cmdr, 'monologuing', 3);
            state.authority = clamp(state.authority + 6, 0, 100);
            return `You wheel out a whiteboard covered in red yarn. Half the minions take notes; the other half fake summoning sickness to leave early.`;
          }
        }
      ]
    }),
    planeswalker: () => ({
      headline: `Unannounced Guest: ${spell.name} Drops By`,
      body: `A shimmering tear in the Blind Eternities opens right over the dining table and ${spell.name} strolls in with massive main-character energy. They immediately start critiquing your deck's mana curve in front of ${m1Name}.`,
      choices: [
        {
          label: `Remind them whose Command Zone this is!`,
          sub: `Authority +10, you gain Hexproof Ego (3t), loyal minions cheer (+10 Opinion).`,
          tags: ['bold', 'ambitious'],
          stressDelta: stressDeltaFor(['bold', 'ambitious']),
          run: () => {
            state.authority = clamp(state.authority + 10, 0, 100);
            addTempTrait(cmdr, 'hexproof_ego', 3);
            if (m1) addMemory(m1, `Stood up to ${spell.name}!`, 14, 4);
            return `"Notice how YOU'RE in the 99 and I'M on the throne?" ${spell.name} blinks, coughs politely, and ticks up a loyalty counter in silence.`;
          }
        },
        {
          label: `Roll out the red carpet and ask for Multiverse gossip`,
          sub: `Stress -14, ${m1Name} gets jealous of the VIP treatment (-10 Opinion).`,
          tags: ['generous', 'chaotic'],
          stressDelta: stressDeltaFor(['generous', 'chaotic']) - 14,
          run: () => {
            if (m1) addMemory(m1, `Ignored me for ${spell.name}`, -10, 4);
            addTempTrait(cmdr, 'vibing', 3);
            return `You swap outrageous stories about Ravnica over tea. Refreshing! Though ${m1Name} grumbles about "Planeswalker privilege."`;
          }
        },
        {
          label: `Convince ${spell.name} to give ${m1Name} a pep talk`,
          sub: `${m1Name} gets Main Character Aura (+20 Opinion)!`,
          tags: ['loyal', 'generous'],
          stressDelta: stressDeltaFor(['loyal', 'generous']),
          run: () => {
            if (m1) { addTempTrait(m1, 'inspiring_aura', 4); addMemory(m1, `Introduced me to ${spell.name}!`, 20, 5); }
            return `${m1Name} gets an autograph on their shield and walks on clouds for the rest of the week.`;
          }
        }
      ]
    })
  };

  const built = (templates[archetype] || templates.sorcery)();
  // Optionally inject a trait-gated bonus choice!
  if (hasTrait('greedy') && built.choices.length < 4) {
    built.choices.push({
      special: 'Greedy Trait',
      label: `Sell tickets to watch ${spell.name} unfold`,
      sub: 'Peak hustle! Gain Drunk on Treasure (3t), +5 Authority, -10 Stress.',
      tags: ['greedy'],
      stressDelta: -10,
      run: () => {
        addTempTrait(cmdr, 'drunk_on_treasure', 3);
        state.authority = clamp(state.authority + 5, 0, 100);
        return `You set up a velvet rope and charge two Treasure tokens for front-row seats. Capitalism wins again.`;
      }
    });
  } else if (cStats.power.total >= 5 && built.choices.length < 4) {
    built.choices.push({
      special: `Power ${cStats.power.total}`,
      label: `Flex your ${cStats.power.total}/${cStats.toughness.total} frame until ${spell.name} resolves in your favor`,
      sub: 'Pure combat clout! +9 Authority, Bloodthirsty/Reckless minions cheer.',
      tags: ['bold'],
      stressDelta: stressDeltaFor(['bold']),
      run: () => {
        state.authority = clamp(state.authority + 9, 0, 100);
        state.minions.filter(m => !m.sideboarded && (m.permTraits.includes('bloodthirsty') || m.permTraits.includes('reckless')))
          .forEach(m => addMemory(m, 'Solved a spell by flexing!', 12, 4));
        return `The stack trembles under the sheer weight of your ${cStats.power.total}/${cStats.toughness.total} stat line and quietly resolves exactly the way you wanted.`;
      }
    });
  }

  return { spell, m1, m2, ...built };
}
