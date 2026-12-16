import { classifyCard, deriveCardFunctionTags, resolveCastleWing } from './classifier.js';
import { computeCreatureProfile, entityHasAbility, getEntityProfile } from './creatureProfile.js';
import { PRESET_DECKS } from './data/presets.js';
import { TRAITS } from './data/traits.js';
import { directNextEvent } from './events/index.js';
import {
  applyAllianceDefenseReactions,
  syncFactionsAndRelations,
} from './factions.js';
import { checkZeroToughnessDeaths } from './graveyard.js';
import { addMemory, addTempTrait, logChronicle } from './mutations.js';
import { computeOpinion, computePairOpinion, getEffectiveStats } from './opinion.js';
import { deriveCardThemeTags } from './themes.js';
import { clamp, fmtSigned, hashStr } from './utils.js';
import type {
  ActionResult,
  ClassifiedCard,
  CourtRole,
  Entity,
  GameState,
  MilestoneInfo,
  MinionActionType,
  SpellCard,
} from './types.js';

export function createEntityFromCard(card: ClassifiedCard, idx: number): Entity {
  const baseStats = card.stats ? { ...card.stats } : { power: 2, toughness: 2 };
  const profile =
    card.abilityTags && card.statArchetype
      ? {
          keywords: card.keywords ? [...card.keywords] : [],
          abilityTags: [...card.abilityTags],
          statArchetype: card.statArchetype,
          cmc: card.cmc ?? null,
        }
      : computeCreatureProfile({
          name: card.name,
          types: card.types || 'Creature',
          stats: baseStats,
          printedPower: card.printedPower ?? null,
          printedToughness: card.printedToughness ?? null,
          manaCost: card.manaCost ?? null,
          cmc: card.cmc ?? null,
          oracleText: card.oracleText ?? null,
          keywords: card.keywords ?? null,
        });

  return {
    id: `ent_${idx}_${hashStr(card.name)}`,
    name: card.name,
    types: card.types || 'Creature',
    colors: card.colors && card.colors.length ? [...card.colors] : ['C'],
    artUrl: card.artUrl || null,
    imageUrl: card.imageUrl || null,
    manaCost: card.manaCost || null,
    cmc: profile.cmc,
    oracleText: card.oracleText ?? null,
    flavorText: card.flavorText ?? null,
    keywords: profile.keywords,
    abilityTags: profile.abilityTags,
    statArchetype: profile.statArchetype,
    baseStats,
    printedPower: card.printedPower ?? null,
    printedToughness: card.printedToughness ?? null,
    permTraits: card.traits ? [...card.traits] : ['humble', 'loyal'],
    tempTraits: [],
    memories: [],
    role: null,
    sideboarded: false,
    interactedThisTurn: false,
    set: card.set ?? null,
    setName: card.setName ?? null,
    collectorNumber: card.collectorNumber ?? null,
    scryfallId: card.scryfallId ?? null,
    artist: card.artist ?? null,
  };
}

export function drawNextSpellEvent(
  state: GameState,
  specificSpell: SpellCard | null = null,
  specificCreature: Entity | null = null,
): void {
  const nextEvent = directNextEvent(state, { specificSpell, specificCreature });
  if (!nextEvent) return;
  state.currentEvent = nextEvent;
  state.eventResolved = false;
  state.eventOutcomeText = '';
}

export function createInitialState(
  deckName: string,
  cmdrCard: ClassifiedCard,
  creatureCards: ClassifiedCard[],
  spellCards: ClassifiedCard[],
): GameState {
  // Strictly enforce only summon/creature spells in the Court!
  const validCreatures = creatureCards.filter((c) => c.cat === 'creature');
  const strayNonCreatures = creatureCards.filter((c) => c.cat !== 'creature');
  const creatures =
    validCreatures.length > 0
      ? validCreatures
      : [
          classifyCard('Solemn Simulacrum'),
          classifyCard('Birds of Paradise'),
          classifyCard('Llanowar Elves'),
        ];
  const combinedSpells = [...spellCards, ...strayNonCreatures];
  const spells =
    combinedSpells.length > 0
      ? combinedSpells
      : [
          classifyCard('Sol Ring'),
          classifyCard('Command Tower'),
          classifyCard('Lightning Greaves'),
        ];

  const commander = createEntityFromCard(cmdrCard, 0);
  const minions = creatures.map((c, i) => createEntityFromCard(c, i + 1));

  if (minions[0]) addTempTrait(minions[0], 'summoning_sick', 2);
  if (minions[1]) addTempTrait(minions[1], 'vibing', 3);

  const state: GameState = {
    deckName,
    turn: 1,
    authority: 72,
    stress: 10,
    ap: 2,
    maxAp: 2,
    commander,
    minions,
    spells: spells.map((s, i) => ({
      id: `sp_${i}`,
      name: s.name,
      cat: s.cat,
      colors: [...s.colors],
      types: s.types,
      artUrl: s.artUrl,
      imageUrl: s.imageUrl ?? null,
      manaCost: s.manaCost ?? null,
      cmc: s.cmc ?? null,
      oracleText: s.oracleText ?? null,
      flavorText: s.flavorText ?? null,
      keywords: s.keywords ? [...s.keywords] : undefined,
      timesCast: 0,
      wing: s.wing ?? resolveCastleWing(s.cat, s.types, { name: s.name }),
      functionTags: s.functionTags
        ? [...s.functionTags]
        : deriveCardFunctionTags(s.name, s.cat, s.types, s.oracleText || ''),
      themeTags: s.themeTags
        ? [...s.themeTags]
        : deriveCardThemeTags({
            name: s.name,
            cat: s.cat,
            types: s.types,
            oracleText: s.oracleText ?? null,
            flavorText: s.flavorText ?? null,
            keywords: s.keywords,
            colors: s.colors,
          }),
      set: s.set ?? null,
      setName: s.setName ?? null,
      collectorNumber: s.collectorNumber ?? null,
      scryfallId: s.scryfallId ?? null,
      artist: s.artist ?? null,
    })),
    currentEvent: null,
    eventResolved: false,
    eventOutcomeText: '',
    plots: [],
    relations: [],
    coalitions: [],
    pairMods: {},
    chronicle: [],
    milestoneShown: null,
    eventHistory: {},
    castleFlags: {},
    itemCustody: {},
    pendingFollowUps: [],
  };

  syncFactionsAndRelations(state, { silent: true });

  logChronicle(
    state,
    `${commander.name} ascended to the Command Zone with ${minions.length} creature minions and ${spells.length} spell events.`,
    'good',
  );
  drawNextSpellEvent(state);
  return state;
}

export function loadPresetDeckState(presetKey: string): GameState | null {
  const p = PRESET_DECKS[presetKey];
  if (!p) return null;
  const cmdrCard = classifyCard(p.commander, 'Commander');
  const creatureCards = p.creatures.map((n) => classifyCard(n, 'Creatures'));
  const spellCards = p.spells.map((n) => classifyCard(n));
  return createInitialState(p.name, cmdrCard, creatureCards, spellCards);
}

export function checkMilestones(state: GameState): MilestoneInfo | null {
  if (state.milestoneShown) return null;
  const active = state.minions.filter((m) => !m.sideboarded);
  const avg = active.length
    ? Math.round(
        active.reduce((s, m) => s + computeOpinion(m, state.commander, state).score, 0) /
          active.length,
      )
    : 0;

  if (state.authority <= 0) {
    const info: MilestoneInfo = {
      title: 'Mutiny in the 99!',
      desc: `Your minions formed a union, gently escorted ${state.commander.name} out of the Command Zone, and elected the Sol Ring as interim leader. You can restart or keep playing in exile!`,
      tone: 'bad',
    };
    state.milestoneShown = info.title;
    return info;
  }

  if (state.turn >= 6 && avg >= 45 && state.authority >= 75) {
    const info: MilestoneInfo = {
      title: 'Beloved Legend of the Table!',
      desc: `Average Deck Opinion hit ${fmtSigned(avg)} with ${state.authority} Authority! Your minions wrote a glowing ballad about your mana curve. Keep playing endlessly or try another deck!`,
      tone: 'good',
    };
    state.milestoneShown = info.title;
    return info;
  }

  return null;
}

export function resolveEventChoice(
  state: GameState,
  choiceIdx: number,
): { outcome: string; milestone: MilestoneInfo | null } | null {
  if (!state.currentEvent || state.eventResolved) return null;
  const choice = state.currentEvent.choices[choiceIdx];
  if (!choice) return null;

  // Snapshot featured minions' opinion before resolution so Allies can defend them
  const beforeScores = new Map<string, number>();
  for (const featuredMinion of [state.currentEvent.m1, state.currentEvent.m2]) {
    if (featuredMinion && !featuredMinion.sideboarded) {
      beforeScores.set(
        featuredMinion.id,
        computeOpinion(featuredMinion, state.commander, state).score,
      );
    }
  }

  if (choice.stressDelta) {
    state.stress = clamp(state.stress + choice.stressDelta, 0, 100);
  }
  const outcome = choice.run();
  state.eventResolved = true;
  const eventLabel = state.currentEvent.featuredCard?.name || state.currentEvent.spell.name;
  logChronicle(state, `[${eventLabel}] ${outcome}`, 'neutral');
  const graveyardTransitions = checkZeroToughnessDeaths(state);
  const allianceNotes = applyAllianceDefenseReactions(state, beforeScores);
  syncFactionsAndRelations(state);
  const extras = [...graveyardTransitions.map((t) => t.message), ...allianceNotes];
  const fullOutcome = extras.length > 0 ? `${outcome} ${extras.join(' ')}` : outcome;
  state.eventOutcomeText = fullOutcome;
  const milestone = checkMilestones(state);
  return { outcome: fullOutcome, milestone };
}

export function advanceTurn(state: GameState): { milestone: MilestoneInfo | null } {
  if (!state.eventResolved && state.currentEvent) {
    const ignoredLabel = state.currentEvent.featuredCard?.name || state.currentEvent.spell.name;
    logChronicle(
      state,
      `You ignored ${ignoredLabel} during court. Minions found it weird.`,
      'warn',
    );
    state.authority = clamp(state.authority - 3, 0, 100);
  }

  state.turn++;
  state.ap = state.maxAp;
  state.minions.forEach((m) => {
    m.interactedThisTurn = false;
  });

  // 1. Tick down temporary traits & memories
  const tickTemp = (ent: Entity, isCmdr: boolean) => {
    const expired: string[] = [];
    let returnedFromGraveyard = false;
    ent.tempTraits = ent.tempTraits.filter((t) => {
      t.turns--;
      if (t.turns <= 0) {
        if (t.id === 'in_the_graveyard') {
          returnedFromGraveyard = true;
        }
        expired.push(TRAITS[t.id]?.name || t.id);
        return false;
      }
      return true;
    });
    if (isCmdr && expired.length) {
      logChronicle(state, `${ent.name} is no longer ${expired.join(', ')}.`, 'neutral');
    } else if (!isCmdr && returnedFromGraveyard) {
      logChronicle(
        state,
        `🪦 ${ent.name} climbed back up from the Crypts and rejoined the Great Hall!`,
        'neutral',
      );
    }
  };
  tickTemp(state.commander, true);
  state.minions.forEach((m) => {
    tickTemp(m, false);
    m.memories = m.memories.filter((mem) => {
      mem.turns--;
      return mem.turns > 0;
    });
  });

  // 2. Court Role passive effects (flavored by creature stats & abilities)
  const jester = state.minions.find((m) => !m.sideboarded && m.role === 'jester');
  if (jester) {
    if (entityHasAbility(jester, 'deathtouch') || entityHasAbility(jester, 'menace')) {
      state.stress = clamp(state.stress - 6, 0, 100);
      logChronicle(
        state,
        `Court Jester ${jester.name} delivered a darkly intimidating comedy set—everyone laughed very nervously (-6 Stress).`,
        'good',
      );
    } else if (entityHasAbility(jester, 'flash') || entityHasAbility(jester, 'token_maker')) {
      state.stress = clamp(state.stress - 10, 0, 100);
      logChronicle(
        state,
        `Court Jester ${jester.name} conjured surprise slapstick tokens across the Great Hall (-10 Stress)!`,
        'good',
      );
    } else {
      state.stress = clamp(state.stress - 8, 0, 100);
      logChronicle(
        state,
        `Court Jester ${jester.name} juggled mana rocks to ease your Stress (-8).`,
        'good',
      );
    }
  }
  const lt = state.minions.find((m) => !m.sideboarded && m.role === 'lieutenant');
  if (lt) {
    const ltProfile = getEntityProfile(lt);
    if (
      entityHasAbility(lt, 'lord_buffer') ||
      entityHasAbility(lt, 'vigilance') ||
      ltProfile.statArchetype === 'colossus'
    ) {
      state.authority = clamp(state.authority + 3, 0, 100);
      logChronicle(
        state,
        `Lieutenant ${lt.name} drilled the courtyard watch with crisp military discipline (+3 Authority).`,
        'good',
      );
    } else {
      state.authority = clamp(state.authority + 2, 0, 100);
    }
  }

  // 3. Autonomous Minion-to-Minion Social Drama (ability- & stat-aware!)
  const active = state.minions.filter((m) => !m.sideboarded);
  if (active.length >= 2) {
    const a = active[Math.floor(Math.random() * active.length)];
    const others = active.filter((x) => x.id !== a.id);
    const b = others[Math.floor(Math.random() * others.length)];
    const pairOp = computePairOpinion(a, b, state.pairMods);
    const pairKey = [a.id, b.id].sort().join('::');
    const aProf = getEntityProfile(a);
    const bProf = getEntityProfile(b);

    if (pairOp >= 15) {
      state.pairMods[pairKey] = clamp((state.pairMods[pairKey] || 0) + 8, -60, 60);
      let msg: string;
      if (entityHasAbility(a, 'flying') && entityHasAbility(b, 'flying')) {
        msg = `${a.name} and ${b.name} perched together on the castle battlements gossiping about groundbound creatures.`;
      } else if (entityHasAbility(a, 'mana_dork') && entityHasAbility(b, 'card_draw')) {
        msg = `${a.name} and ${b.name} bonded in the Grand Library nerding out over turn-two value curves.`;
      } else {
        const jokes = [
          `${a.name} and ${b.name} bonded over snacks in the Command Tower breakroom.`,
          `${a.name} complimented ${b.name}'s flavor text; their friendship deepened!`,
          `${a.name} and ${b.name} formed a two-creature book club.`,
        ];
        msg = jokes[Math.floor(Math.random() * jokes.length)];
      }
      logChronicle(state, msg, 'neutral');
    } else if (pairOp <= -12) {
      state.pairMods[pairKey] = clamp((state.pairMods[pairKey] || 0) - 10, -60, 60);
      let msg: string;
      if (entityHasAbility(a, 'sac_outlet') && entityHasAbility(b, 'token_maker')) {
        msg = `${a.name} stared hungrily at ${b.name}'s freshly made tokens; ${b.name} filed a restraining edict!`;
      } else if (
        (entityHasAbility(a, 'trample') || aProf.statArchetype === 'colossus') &&
        (bProf.statArchetype === 'fragile_one_toughness' || bProf.statArchetype === 'small_fry')
      ) {
        msg = `${a.name} accidentally stepped straight over tiny ${b.name} in the Great Hall without noticing!`;
      } else {
        const feuds = [
          `${a.name} stole ${b.name}'s labeled yogurt from the Command Zone fridge!`,
          `${a.name} and ${b.name} got into a shouting match over who gets priority in combat.`,
          `${a.name} accidentally tapped ${b.name} while stretching; tension rises!`,
        ];
        msg = feuds[Math.floor(Math.random() * feuds.length)];
      }
      logChronicle(state, msg, 'warn');
    } else if (Math.random() < 0.45) {
      const spontaneous: Array<[string, string]> = [
        ['vibing', `${a.name} found a sunny windowsill and is now Unbothered & Vibing.`],
        ['overworked', `${a.name} feels Carrying the Mana Base and wants a raise.`],
        ['monologuing', `${a.name} started Combo Monologuing at lunch.`],
        ['drunk_on_treasure', `${a.name} found a loose Treasure token under the couch!`],
      ];
      const [tid, msg] = spontaneous[Math.floor(Math.random() * spontaneous.length)];
      addTempTrait(a, tid, 3);
      logChronicle(state, msg, 'neutral');
    }
  }

  // 4. Adoring Minion Spontaneous Gift (flavored by creature abilities!)
  const adoring = active.filter((m) => computeOpinion(m, state.commander, state).score >= 60);
  if (adoring.length > 0 && Math.random() < 0.45) {
    const fan = adoring[Math.floor(Math.random() * adoring.length)];
    const fanProf = getEntityProfile(fan);
    if (entityHasAbility(fan, 'mana_dork')) {
      state.authority = clamp(state.authority + 5, 0, 100);
      state.stress = clamp(state.stress - 6, 0, 100);
      logChronicle(
        state,
        `Devoted mana-dork ${fan.name} tapped early to brew turbo-mana espresso (+5 Authority, -6 Stress).`,
        'good',
      );
    } else if (entityHasAbility(fan, 'lifegain_drain') || entityHasAbility(fan, 'lifelink')) {
      state.authority = clamp(state.authority + 3, 0, 100);
      state.stress = clamp(state.stress - 10, 0, 100);
      logChronicle(
        state,
        `Devoted minion ${fan.name} brought you a soothing vitality tonic (+3 Authority, -10 Stress).`,
        'good',
      );
    } else if (entityHasAbility(fan, 'card_draw')) {
      state.authority = clamp(state.authority + 6, 0, 100);
      state.stress = clamp(state.stress - 4, 0, 100);
      logChronicle(
        state,
        `Devoted scholar ${fan.name} fetched rare tactical scrolls from the Grand Library (+6 Authority, -4 Stress).`,
        'good',
      );
    } else if (entityHasAbility(fan, 'treasure_maker')) {
      state.authority = clamp(state.authority + 5, 0, 100);
      state.stress = clamp(state.stress - 5, 0, 100);
      addTempTrait(state.commander, 'drunk_on_treasure', 2);
      logChronicle(
        state,
        `Devoted minion ${fan.name} dropped a gleaming Tribute pouch into the Treasury (+5 Authority, -5 Stress)!`,
        'good',
      );
    } else if (fanProf.statArchetype === 'colossus' || entityHasAbility(fan, 'vigilance')) {
      state.authority = clamp(state.authority + 4, 0, 100);
      state.plots.forEach((p) => {
        p.progress = Math.max(0, p.progress - 14);
      });
      logChronicle(
        state,
        `Loyal sentinel ${fan.name} stood towering watch outside the Throne Room (+4 Authority, deterred plots!).`,
        'good',
      );
    } else {
      state.authority = clamp(state.authority + 4, 0, 100);
      state.stress = clamp(state.stress - 6, 0, 100);
      logChronicle(
        state,
        `Devoted minion ${fan.name} brewed you artisanal mana-espresso (+4 Authority, -6 Stress).`,
        'good',
      );
    }
  }

  // 5. Hostile Minions Hatch or Advance Plots (flavored by creature abilities!)
  const hostile = active.filter((m) => computeOpinion(m, state.commander, state).score <= -35);
  state.plots = state.plots.filter((p) => {
    const leader = state.minions.find((m) => m.id === p.leaderId);
    if (!leader || leader.sideboarded || computeOpinion(leader, state.commander, state).score > -20) {
      logChronicle(
        state,
        `Plot "${p.title}" collapsed after ${leader ? leader.name : 'its leader'} lost interest!`,
        'good',
      );
      return false;
    }
    return true;
  });

  for (const plot of [...state.plots]) {
    plot.progress += 28 + Math.floor(Math.random() * 14);
    if (plot.progress >= 100) {
      const leader = state.minions.find((m) => m.id === plot.leaderId);
      state.authority = clamp(state.authority - 16, 0, 100);
      state.stress = clamp(state.stress + 14, 0, 100);
      addTempTrait(state.commander, 'boardwipe_paranoid', 3);
      logChronicle(
        state,
        `PLOT TRIGGERED! ${leader ? leader.name : 'Rebels'} executed "${plot.title}"! (-16 Authority, +14 Stress)`,
        'bad',
      );
      state.plots = state.plots.filter((p) => p !== plot);
    }
  }

  if (hostile.length > 0 && state.plots.length < 2 && Math.random() < 0.65) {
    const candidate = hostile.find((h) => !state.plots.some((p) => p.leaderId === h.id));
    if (candidate) {
      let title: string;
      if (entityHasAbility(candidate, 'tax_stax')) {
        title = 'The Unauthorized Hallway Tollbooth Coup';
      } else if (entityHasAbility(candidate, 'graveyard_recursion') || entityHasAbility(candidate, 'death_trigger')) {
        title = 'The Great Crypts Walkout';
      } else if (entityHasAbility(candidate, 'flying')) {
        title = 'The Battlement Protest Leaflet Drop';
      } else {
        const plotTitles = [
          'The "Rule 0" Intervention',
          'Plot to Tuck Commander to the Bottom of the Library',
          'Petition to Swap Commanders',
          'Great Mana-Rock Strike',
        ];
        title = plotTitles[Math.floor(Math.random() * plotTitles.length)];
      }
      state.plots.push({ id: `plt_${Date.now()}`, leaderId: candidate.id, title, progress: 30 });
      logChronicle(state, `Whispered intrigue: ${candidate.name} started "${title}"!`, 'bad');
    }
  }

  // 6. Stress Break Check (Classic CK3!)
  if (state.stress >= 85) {
    const breaks: Array<[string, string]> = [
      ['monologuing', 'Stress Break! You cornered everyone for an unhinged 2-hour combo monologue.'],
      ['boardwipe_paranoid', 'Stress Break! You nailed all the furniture to the floor in fear of a boardwipe.'],
      ['drunk_on_treasure', 'Stress Break! You went on a reckless Treasure-spending spree.'],
      ['rhystic_cursed', 'Stress Break! You started aggressively asking furniture if it pays the 1.'],
    ];
    const [tid, msg] = breaks[Math.floor(Math.random() * breaks.length)];
    addTempTrait(state.commander, tid, 4);
    state.stress = 45;
    state.authority = clamp(state.authority - 8, 0, 100);
    logChronicle(state, msg, 'bad');
  }

  // 7. State-based toughness check (catches spontaneous debuffs like Overworked)
  checkZeroToughnessDeaths(state);

  // 8. Sync minion Alliances, Rivalries, and advance Coalition Faction mutiny progress
  syncFactionsAndRelations(state, { advanceCoalitions: true });

  // 9. Prune stale item custody entries if a holder left or was benched
  if (state.itemCustody) {
    const activeIds = new Set([state.commander.id, ...active.map((m) => m.id)]);
    for (const [itemKey, holderId] of Object.entries(state.itemCustody)) {
      if (!activeIds.has(holderId)) {
        delete state.itemCustody[itemKey];
      }
    }
  }

  const milestone = checkMilestones(state);
  drawNextSpellEvent(state);
  return { milestone };
}

export function performMinionAction(
  state: GameState,
  minionId: string,
  actionType: MinionActionType,
): ActionResult | null {
  if (state.ap <= 0) return null;
  const m = state.minions.find((x) => x.id === minionId);
  if (!m || m.sideboarded) return null;

  const cStats = getEffectiveStats(state.commander);
  const mStats = getEffectiveStats(m);
  const cProfile = getEntityProfile(state.commander);
  const mProfile = getEntityProfile(m);
  const cHas = (t: string) =>
    state.commander.permTraits.includes(t) ||
    state.commander.tempTraits.some((x) => x.id === t);
  const mHas = (t: string) => m.permTraits.includes(t);
  const cAb = (tag: (typeof cProfile.abilityTags)[number]) => cProfile.abilityTags.includes(tag);
  const mAb = (tag: (typeof mProfile.abilityTags)[number]) => mProfile.abilityTags.includes(tag);
  const cmdrPT = `${cStats.power.total}/${cStats.toughness.total}`;
  const minionPT = `${mStats.power.total}/${mStats.toughness.total}`;
  state.ap--;
  m.interactedThisTurn = true;

  let msg = '';
  let tone: ActionResult['tone'] = 'neutral';

  if (actionType === 'banter') {
    const socialBonus =
      (cHas('dramatic') || cHas('generous') || cHas('honest') || cHas('inspiring_aura') ? 2 : 0) -
      (cHas('arrogant') || cHas('rhystic_cursed') ? 2 : 0);
    const roll = cStats.toughness.total + socialBonus + Math.floor(Math.random() * 5);

    if (mAb('haste') && !mHas('stoic')) {
      addMemory(m, 'Speed-ran banter with Commander', 16, 4);
      state.stress = clamp(state.stress - 5, 0, 100);
      msg = `Because ${m.name} has Haste, they interrupt your punchline halfway through, finish the joke faster, and already sprint off toward Combat! (+16 Opinion, -5 Stress)`;
      tone = 'good';
    } else if (mAb('vigilance')) {
      addMemory(m, 'Bonded while standing courtyard watch', 14, 4);
      state.authority = clamp(state.authority + 3, 0, 100);
      state.stress = clamp(state.stress - 4, 0, 100);
      msg = `${m.name} insists on standing rigid Vigilance watch the entire time you chat—never untapping their gaze from the battlements, yet smiling warmly at your stories. (+14 Opinion, +3 Authority)`;
      tone = 'good';
    } else if (mAb('card_draw') || mAb('etb_value')) {
      const gain = 18;
      addMemory(m, 'Grand Library trivia & dramatic banter', gain, 5);
      state.stress = clamp(state.stress - 7, 0, 100);
      msg = `${m.name} turns casual small talk into ${
        mAb('card_draw')
          ? 'a lively Grand Library trivia duel over arcane scrolls'
          : 'a grand theatrical entrance with bonus value triggers'
      }. Both of you leave grinning! (+${gain} Opinion, -7 Stress)`;
      tone = 'good';
    } else if (mHas('stoic') && roll < 7) {
      addMemory(m, 'Annoying small talk', -10, 4);
      msg = `You crack your best mana-curve joke to ${m.name}. Because they are Stoic, they stare silently for ten seconds and say "Pass priority." (-10 Opinion)`;
      tone = 'warn';
    } else if (roll >= 5 || mHas('dramatic') || mHas('generous') || mHas('humble')) {
      const gain = mHas('dramatic') || mHas('humble') ? 20 : 15;
      addMemory(m, 'Great banter with Commander', gain, 5);
      state.stress = clamp(state.stress - 6, 0, 100);
      msg = `You swap outrageous stories about countering blue players with ${m.name}. They snort-laugh so hard they almost tap themselves! (+${gain} Opinion, -6 Stress)`;
      tone = 'good';
    } else {
      addMemory(m, 'Awkward pep talk', -8, 3);
      msg = `You accidentally forget ${m.name}'s creature type mid-compliment. Awkward silence fills the corridor. (-8 Opinion)`;
      tone = 'warn';
    }
  } else if (actionType === 'bribe') {
    if (mHas('honest') || mHas('pious')) {
      addMemory(m, 'Tried to bribe me!', -20, 5);
      state.stress = clamp(state.stress + 8, 0, 100);
      msg = `You discreetly slide two shiny Treasure tokens toward ${m.name}. Because they are ${
        mHas('honest') ? 'Honest' : 'Pious'
      }, they loudly denounce you in front of the entire deck! (-20 Opinion, +8 Stress)`;
      tone = 'bad';
    } else if (mAb('tax_stax')) {
      addMemory(m, 'Paid my mandatory toll on time', 16, 4);
      state.authority = clamp(state.authority + 3, 0, 100);
      msg = `${m.name} doesn't even treat your Treasury gift as a bribe—they stamp it "LEGAL {1} TOLL PAID" and give you an approving nod. (+16 Opinion, +3 Authority)`;
      tone = 'good';
    } else if (mAb('mana_dork') || mAb('treasure_maker')) {
      const gain = mAb('treasure_maker') ? 24 : 16;
      addMemory(m, 'Negotiated a sharp Treasury exchange rate', gain, 5);
      addTempTrait(m, 'drunk_on_treasure', 3);
      msg = `${m.name} weighs your Treasure pouch with professional scrutiny, critiques your mana-to-gold exchange rate, and negotiates an extra {1} tip before grinning widely. (+${gain} Opinion)`;
      tone = 'good';
    } else if (
      mHas('greedy') ||
      mHas('scheming') ||
      cHas('greedy') ||
      cHas('drunk_on_treasure') ||
      cStats.power.total + cStats.toughness.total >= 8
    ) {
      const gain = mHas('greedy') ? 26 : 18;
      addMemory(m, 'Generous Treasure "bonus"', gain, 5);
      addTempTrait(m, 'drunk_on_treasure', 3);
      msg = `You toss a jingling sack of Treasure tokens to ${m.name}. Their eyes literally turn into golden mana pips. "Now THIS is leadership!" (+${gain} Opinion)`;
      tone = 'good';
    } else {
      addMemory(m, 'Small Treasure gift', 10, 4);
      msg = `${m.name} accepts your shiny mana rock politely. "Thanks, boss. I'll buy a nicer sleeve." (+10 Opinion)`;
      tone = 'good';
    }
  } else if (actionType === 'spar') {
    if (mAb('deathtouch')) {
      addMemory(m, 'Respected my deadly edge in a spar!', 16, 5);
      state.stress = clamp(state.stress + 6, 0, 100);
      msg = `Even at ${minionPT}, ${m.name} flashes a lethal Deathtouch blade! Your ${cmdrPT} frame freezes mid-swing and cautiously calls it a respectful draw. (+16 Opinion, +6 Stress)`;
      tone = 'warn';
    } else if (mAb('flying') && !cAb('flying') && !cAb('reach')) {
      addMemory(m, 'Taunted Commander from the rafters', 10, 4);
      addTempTrait(m, 'vibing', 2);
      msg = `${m.name} spreads their wings and hovers twenty feet above the training yard rafters, happily pelting your groundbound ${cmdrPT} frame with acorns! (+10 Opinion)`;
      tone = 'warn';
    } else if (mAb('defender') || mProfile.statArchetype === 'wall_defender') {
      addMemory(m, 'Immovable Wall spar session', 14, 4);
      addTempTrait(state.commander, 'tapped_out', 2);
      msg = `${m.name} (${minionPT}) plants their Defender shield and refuses to swing back—calmly stonewalling every single hit until you collapse winded on the cobblestones! (+14 Opinion, Tapped Out)`;
      tone = 'neutral';
    } else if (mAb('indestructible')) {
      addMemory(m, 'Shrugged off Commander\'s best shot', 18, 5);
      state.authority = clamp(state.authority + 3, 0, 100);
      msg = `You unleash your hardest ${cmdrPT} strike—and ${m.name} doesn't even blink thanks to Indestructible! They dust off their shoulder with a proud chuckle. (+18 Opinion, +3 Authority)`;
      tone = 'good';
    } else if (mAb('first_strike') || mAb('double_strike')) {
      const strikeLabel = mAb('double_strike') ? 'Double Strike' : 'First Strike';
      addMemory(m, `Showed off my ${strikeLabel} speed`, 16, 4);
      state.authority = clamp(state.authority + 3, 0, 100);
      msg = `Before you even draw your practice sword, ${m.name}'s ${strikeLabel} lands a lightning-quick wooden tap on your helmet! The training yard bursts into applause. (+16 Opinion, +3 Authority)`;
      tone = 'good';
    } else if (mAb('trample') || mProfile.statArchetype === 'colossus') {
      addMemory(m, 'Glorious hedge-flattening spar!', 20, 5);
      state.authority = clamp(state.authority + 5, 0, 100);
      msg = `Your bout with ${m.name} (${minionPT}) turns into a thunderous Trample rampage that flattens three castle hedges and wins massive courtyard respect! (+20 Opinion, +5 Authority)`;
      tone = 'good';
    } else if (mHas('pacifist') || mHas('feeble')) {
      addMemory(m, 'Bullied me into sparring', -18, 5);
      addTempTrait(m, 'tapped_out', 2);
      msg = `You challenge ${m.name} to a friendly courtyard brawl. Because they are ${
        mHas('feeble') ? 'Feeble' : 'a Pacifist'
      }, they immediately flop sideways in dramatic protest. (-18 Opinion)`;
      tone = 'bad';
    } else if (mHas('bloodthirsty') || mHas('reckless') || mHas('feral')) {
      addMemory(m, 'Awesome courtyard brawl!', 24, 5);
      state.authority = clamp(state.authority + 5, 0, 100);
      msg = `${m.name} (${minionPT}) WHOOPS with joy and tackles your ${cmdrPT} frame into a shrubbery! Both of you come out bruised and beaming. (+24 Opinion, +5 Authority)`;
      tone = 'good';
    } else if (
      cStats.power.total >= mStats.toughness.total ||
      cStats.power.total + cStats.toughness.total >= mStats.power.total + mStats.toughness.total
    ) {
      addMemory(m, 'Impressive display of Power/Toughness', 12, 4);
      state.authority = clamp(state.authority + 4, 0, 100);
      msg = `You out-flex ${m.name} (${minionPT}) in the training yard. They nod respectfully at your ${cmdrPT} stats. (+12 Opinion, +4 Authority)`;
      tone = 'good';
    } else {
      addMemory(m, 'Beaten by me in a spar', -6, 3);
      addTempTrait(state.commander, 'summoning_sick', 2);
      msg = `Oops—${m.name} (${minionPT}) easily overpowers your ${cmdrPT} stats and casually suplexes you into a haystack. You feel Summoning Sick.`;
      tone = 'warn';
    }
  } else if (actionType === 'scheme') {
    const intrigueBonus = cHas('scheming') || cHas('cautious') || cHas('ambitious') ? 3 : 0;
    const roll = cStats.toughness.total + intrigueBonus + Math.floor(Math.random() * 5);
    const plotIdx = state.plots.findIndex((p) => p.leaderId === m.id);
    if (plotIdx !== -1 && roll >= 5) {
      const plot = state.plots.splice(plotIdx, 1)[0];
      addMemory(m, 'Out-schemed my plot (respect)', 10, 4);
      state.authority = clamp(state.authority + 8, 0, 100);
      msg = `You slide a folder of hilarious dirt across the table and dismantle ${m.name}'s "${plot.title}" on the spot! (+8 Authority, Plot foiled!)`;
      tone = 'good';
    } else if (mAb('hexproof') || mAb('shroud')) {
      const kw = mAb('shroud') ? 'Shroud' : 'Hexproof';
      addMemory(m, `Deflected nosy gossip with ${kw}`, 6, 3);
      msg = `You try to pry court secrets out of ${m.name}, but ${kw} kicks in: "Sorry boss—target creature cannot be targeted by nosy gossip!" (+6 Opinion)`;
      tone = 'neutral';
    } else if (mAb('ward')) {
      addMemory(m, 'Paid my Ward fee for juicy gossip', 16, 5);
      state.stress = clamp(state.stress + 6, 0, 100);
      state.authority = clamp(state.authority + 4, 0, 100);
      msg = `${m.name}'s Ward makes you pay a small {2} tea-and-favor concession first—then they spill priceless Great Hall gossip! (+16 Opinion, +4 Authority, +6 Stress)`;
      tone = 'good';
    } else if (mAb('flash') || mAb('scry_surveil')) {
      addMemory(m, 'Already saw that rumor coming!', 18, 5);
      state.authority = clamp(state.authority + 4, 0, 100);
      msg = `Before you even finish whispering, ${m.name} (${
        mAb('flash') ? 'Flash' : 'Scry/Surveil'
      }) finishes your sentence with three fresher rumors from the top of the library! (+18 Opinion, +4 Authority)`;
      tone = 'good';
    } else if (mHas('honest') || mHas('loyal')) {
      addMemory(m, 'Shady gossip attempt', -16, 4);
      msg = `You lean in to whisper rumors about the other creatures, and ${m.name} immediately crosses their arms. "We don't gossip in this deck!" (-16 Opinion)`;
      tone = 'bad';
    } else if (roll >= 5 || mHas('scheming')) {
      addMemory(m, 'Juicy late-night gossip', 18, 5);
      state.authority = clamp(state.authority + 3, 0, 100);
      msg = `You and ${m.name} spend an hour roasting the rest of the 99 over midnight tea. Truly bonding! (+18 Opinion)`;
      tone = 'good';
    } else {
      addMemory(m, 'Caught snooping in my stuff', -14, 4);
      msg = `${m.name} catches you peeking at their topdeck. "Hey! No Scrying without permission!" (-14 Opinion)`;
      tone = 'warn';
    }
  }

  logChronicle(state, msg, tone);
  const graveyardTransitions = checkZeroToughnessDeaths(state);
  if (graveyardTransitions.length > 0) {
    return {
      message: `${msg} ${graveyardTransitions.map((t) => t.message).join(' ')}`,
      tone: 'bad',
    };
  }
  return { message: msg, tone };
}

export function assignRole(
  state: GameState,
  minionId: string,
  role: CourtRole,
): ActionResult | null {
  const m = state.minions.find((x) => x.id === minionId);
  if (!m || m.sideboarded) return null;

  if (role) {
    state.minions.forEach((other) => {
      if (other.id !== m.id && other.role === role) {
        other.role = null;
        addMemory(other, 'Stripped of court office', -12, 4);
      }
    });
  }
  m.role = role;

  const profile = getEntityProfile(m);
  const effStats = getEffectiveStats(m);
  const hasAb = (tag: (typeof profile.abilityTags)[number]) => profile.abilityTags.includes(tag);

  let detail = `relieved ${m.name} of their court duties.`;
  if (role === 'lieutenant') {
    if (hasAb('lord_buffer') || hasAb('vigilance') || profile.statArchetype === 'colossus') {
      detail = `appointed ${m.name} as Right-Hand Lieutenant! They immediately begin drilling the courtyard watch with booming confidence.`;
    } else if (profile.statArchetype === 'wall_defender' || effStats.power.total === 0) {
      detail = `appointed ${m.name} (${effStats.power.total}/${effStats.toughness.total}) as Right-Hand Lieutenant—strictly for administrative oversight and clipboard defense.`;
    } else {
      detail = `appointed ${m.name} as Right-Hand Lieutenant! Ambitious minions eye the badge enviously.`;
    }
  } else if (role === 'jester') {
    if (hasAb('deathtouch') || hasAb('menace')) {
      detail = `named ${m.name} Official Court Jester! The Great Hall laughs very nervously at every single punchline.`;
    } else if (hasAb('flash') || hasAb('token_maker')) {
      detail = `named ${m.name} Official Court Jester! Surprise comedic timing and flying props steal the show immediately.`;
    } else {
      detail = `named ${m.name} the Official Court Jester!`;
    }
  } else if (role === 'clamp_volunteer') {
    if (hasAb('death_trigger') || hasAb('graveyard_recursion') || m.permTraits.includes('undying')) {
      detail = `designated ${m.name} as Official Skullclamp Volunteer. They grin darkly: "Honestly? Free value from the Crypts."`;
    } else if (hasAb('indestructible') || effStats.toughness.total >= 4) {
      detail = `designated ${m.name} as Official Skullclamp Volunteer. Unbothered by +1/-1, they tilt the metal helmet like a jaunty hat.`;
    } else if (effStats.toughness.total <= 1) {
      detail = `designated fragile 1-toughness ${m.name} as Official Skullclamp Volunteer! They gasp in sheer mortal terror.`;
    } else {
      detail = `designated ${m.name} as the Official Skullclamp Volunteer. They look deeply betrayed.`;
    }
  }

  const msg = `${state.commander.name} ${detail}`;

  if (role === 'lieutenant') {
    state.minions
      .filter((o) => o.id !== m.id && !o.sideboarded && o.permTraits.includes('ambitious'))
      .forEach((o) => addMemory(o, 'Jealous of new Lieutenant', -10, 4));
  }

  const tone: ActionResult['tone'] =
    role === 'clamp_volunteer' && !hasAb('death_trigger') && !hasAb('graveyard_recursion')
      ? 'warn'
      : 'good';
  logChronicle(state, msg, tone === 'warn' ? 'warn' : 'neutral');
  return { message: msg, tone };
}

export function toggleSideboard(state: GameState, minionId: string): boolean {
  const m = state.minions.find((x) => x.id === minionId);
  if (!m) return false;
  if (!m.sideboarded) {
    m.sideboarded = true;
    m.role = null;
    state.plots = state.plots.filter((p) => p.leaderId !== m.id);
    state.minions
      .filter((o) => !o.sideboarded && computePairOpinion(o, m, state.pairMods) >= 15)
      .forEach((o) => addMemory(o, `Benched my friend ${m.name}`, -12, 4));
    logChronicle(
      state,
      `You benched ${m.name} to the Sideboard to cool off. Their friends are grumbling.`,
      'warn',
    );
  } else {
    m.sideboarded = false;
    addMemory(m, 'Welcomed back from Sideboard', 12, 4);
    logChronicle(state, `You summoned ${m.name} back from the Sideboard into the main deck!`, 'good');
  }
  syncFactionsAndRelations(state, { silent: true });
  return true;
}

export function moveMinionToSpellbook(state: GameState, minionId: string): boolean {
  const idx = state.minions.findIndex((x) => x.id === minionId);
  if (idx === -1) return false;
  const [m] = state.minions.splice(idx, 1);
  state.plots = state.plots.filter((p) => p.leaderId !== m.id);
  if (state.itemCustody) {
    for (const [itemKey, holderId] of Object.entries(state.itemCustody)) {
      if (holderId === m.id) delete state.itemCustody[itemKey];
    }
  }
  state.spells.push({
    id: `sp_${Date.now()}_${hashStr(m.name)}`,
    name: m.name,
    cat: 'sorcery',
    colors: [...m.colors],
    types: 'Spell',
    artUrl: m.artUrl || null,
    imageUrl: m.imageUrl || null,
    manaCost: m.manaCost || null,
    timesCast: 0,
    wing: 'library',
    functionTags: deriveCardFunctionTags(m.name, 'sorcery', 'Spell'),
  });
  logChronicle(
    state,
    `Moved ${m.name} out of the Court and into the Spellbook (Event Pool).`,
    'neutral',
  );
  syncFactionsAndRelations(state, { silent: true });
  return true;
}

export function rallyThe99(state: GameState): ActionResult | null {
  if (state.ap <= 0) return null;
  state.ap--;
  const cStats = getEffectiveStats(state.commander);
  const inspiringCommander =
    cStats.power.total + cStats.toughness.total >= 8 ||
    state.commander.permTraits.some((t) => ['generous', 'loyal', 'dramatic'].includes(t));
  const bonus = inspiringCommander ? 10 : 6;
  state.minions
    .filter((m) => !m.sideboarded)
    .forEach((m) => addMemory(m, 'Rousing Command Zone speech', bonus, 3));
  state.authority = clamp(state.authority + 5, 0, 100);
  const msg = `${state.commander.name} climbed onto a stack of Sol Rings and delivered an impassioned speech! All active minions gain +${bonus} Opinion (3t) and +5 Authority.`;
  logChronicle(state, msg, 'good');
  return { message: msg, tone: 'good' };
}

export function deStressCommander(state: GameState): ActionResult | null {
  if (state.ap <= 0) return null;
  state.ap--;
  state.stress = clamp(state.stress - 22, 0, 100);
  addTempTrait(state.commander, 'vibing', 2);
  const msg = `${state.commander.name} stepped away from the battlefield to re-sleeve their favorite cards and drink chamomile tea. (-22 Stress, gained Unbothered & Vibing!)`;
  logChronicle(state, msg, 'good');
  return { message: msg, tone: 'good' };
}
