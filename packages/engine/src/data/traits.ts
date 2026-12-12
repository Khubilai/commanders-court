import type { StatDef, TraitDef } from '../types.js';

export const STAT_DEFS: readonly StatDef[] = [
  { key: 'might',    label: 'Might',    short: 'MIG', desc: 'Combat prowess, intimidation, and ability to win courtyard brawls.' },
  { key: 'cunning',  label: 'Cunning',  short: 'CUN', desc: 'Schemes, gossip, counter-plots, and plausible deniability.' },
  { key: 'charisma', label: 'Charisma', short: 'CHA', desc: 'Leadership, table politics, and convincing minions not to revolt.' },
  { key: 'arcana',   label: 'Arcana',   short: 'ARC', desc: 'Spellcraft, rules knowledge, and navigating weird stack triggers.' },
  { key: 'greed',    label: 'Greed',    short: 'GRD', desc: 'Mana ramp, treasure hoarding, and squeezing value out of everything.' }
];

export const TRAITS: Record<string, TraitDef> = {
  // --- PERMANENT TRAITS ---
  reckless: {
    id: 'reckless', name: 'Reckless', kind: 'permanent', icon: '🔥',
    stats: { might: 3, cunning: -2 },
    sameOpinion: 16, likes: { chaotic: 15, bloodthirsty: 12, feral: 10 }, dislikes: { cautious: -22, perfectionist: -15 },
    general: 0,
    stressFit: ['bold', 'chaotic'], stressClash: ['cautious'],
    flavor: 'Attacks into open mana without reading a single card.'
  },
  cautious: {
    id: 'cautious', name: 'Cautious', kind: 'permanent', icon: '🛡',
    stats: { cunning: 2, arcana: 2, might: -2 },
    sameOpinion: 14, likes: { stoic: 14, perfectionist: 12 }, dislikes: { reckless: -22, chaotic: -18 },
    general: 0,
    stressFit: ['cautious'], stressClash: ['bold', 'chaotic'],
    flavor: 'Leaves two blue mana open even while brushing their teeth.'
  },
  greedy: {
    id: 'greedy', name: 'Greedy', kind: 'permanent', icon: '🪙',
    stats: { greed: 4, charisma: -2 },
    sameOpinion: -10, likes: { scheming: 12, ambitious: 8 }, dislikes: { generous: -18, pious: -12 },
    general: -4,
    stressFit: ['greedy'], stressClash: ['generous'],
    flavor: 'Counts everyone else\'s Treasure tokens with binoculars.'
  },
  generous: {
    id: 'generous', name: 'Generous', kind: 'permanent', icon: '🎁',
    stats: { charisma: 3, greed: -2 },
    sameOpinion: 18, likes: { loyal: 16, humble: 14, pacifist: 14 }, dislikes: { greedy: -22, sadistic: -25 },
    general: 10,
    stressFit: ['generous'], stressClash: ['greedy', 'cruel'],
    flavor: 'Actually lets people draw cards off Howling Mine.'
  },
  ambitious: {
    id: 'ambitious', name: 'Ambitious', kind: 'permanent', icon: '♛',
    stats: { might: 2, cunning: 2, greed: 2 },
    sameOpinion: -24, likes: { scheming: 10 }, dislikes: { humble: -12, feeble: -10 },
    general: -5,
    stressFit: ['ambitious', 'bold'], stressClash: ['humble'],
    flavor: 'Secretly rehearses their acceptance speech for the Command Zone.'
  },
  loyal: {
    id: 'loyal', name: 'Loyal', kind: 'permanent', icon: '🤝',
    stats: { charisma: 2, might: 1 },
    sameOpinion: 18, likes: { honest: 16, generous: 16, pious: 10 }, dislikes: { scheming: -25, sadistic: -18 },
    general: 10,
    stressFit: ['loyal', 'honest'], stressClash: ['scheming', 'cruel'],
    flavor: 'Would gladly chump-block a 15/15 Eldrazi for you.'
  },
  scheming: {
    id: 'scheming', name: 'Scheming', kind: 'permanent', icon: '🗝',
    stats: { cunning: 4, charisma: -2 },
    sameOpinion: 8, likes: { ambitious: 12, greedy: 10 }, dislikes: { honest: -26, loyal: -14 },
    general: -6,
    stressFit: ['scheming'], stressClash: ['honest'],
    flavor: 'Has three backup plans and a hidden combo under the floorboards.'
  },
  honest: {
    id: 'honest', name: 'Honest', kind: 'permanent', icon: '⚖',
    stats: { charisma: 3, cunning: -2 },
    sameOpinion: 18, likes: { loyal: 18, pious: 14, humble: 12 }, dislikes: { scheming: -28, greedy: -12 },
    general: 8,
    stressFit: ['honest', 'loyal'], stressClash: ['scheming'],
    flavor: 'Announces their own missed triggers out loud.'
  },
  chaotic: {
    id: 'chaotic', name: 'Chaotic', kind: 'permanent', icon: '🎲',
    stats: { might: 2, cunning: 2, arcana: -2 },
    sameOpinion: 22, likes: { reckless: 16, dramatic: 14, feral: 12 }, dislikes: { perfectionist: -25, stoic: -20, cautious: -16 },
    general: 0,
    stressFit: ['chaotic', 'bold'], stressClash: ['cautious', 'lawful'],
    flavor: 'Considers coin flips a legitimate governing philosophy.'
  },
  perfectionist: {
    id: 'perfectionist', name: 'Perfectionist', kind: 'permanent', icon: '✦',
    stats: { arcana: 3, greed: 2, charisma: -1 },
    sameOpinion: 14, likes: { cautious: 12, stoic: 12, pious: 10 }, dislikes: { chaotic: -25, feral: -20, reckless: -16 },
    general: -3,
    stressFit: ['lawful', 'cautious'], stressClash: ['chaotic'],
    flavor: 'Aligns every +1/+1 counter at a strict 90-degree angle.'
  },
  bloodthirsty: {
    id: 'bloodthirsty', name: 'Bloodthirsty', kind: 'permanent', icon: '⚔',
    stats: { might: 4, charisma: -3 },
    sameOpinion: 15, likes: { sadistic: 16, reckless: 14, feral: 12 }, dislikes: { pacifist: -30, humble: -10 },
    general: -8,
    stressFit: ['bold', 'cruel'], stressClash: ['generous', 'cautious'],
    flavor: 'Thinks the Combat Phase should happen twice before breakfast.'
  },
  pacifist: {
    id: 'pacifist', name: 'Pacifist', kind: 'permanent', icon: '🕊',
    stats: { charisma: 3, arcana: 2, might: -4 },
    sameOpinion: 20, likes: { generous: 18, humble: 14, pious: 12 }, dislikes: { bloodthirsty: -30, sadistic: -30, reckless: -14 },
    general: 8,
    stressFit: ['generous', 'cautious'], stressClash: ['bold', 'cruel'],
    flavor: 'Holds up a tiny sign reading "Can\'t we all just ramp?"'
  },
  sadistic: {
    id: 'sadistic', name: 'Sadistic', kind: 'permanent', icon: '🩸',
    stats: { might: 2, cunning: 2, charisma: -3 },
    sameOpinion: 10, likes: { bloodthirsty: 16, scheming: 10 }, dislikes: { generous: -26, pious: -26, pacifist: -28 },
    general: -12,
    stressFit: ['cruel'], stressClash: ['generous'],
    flavor: 'Genuinely enjoys sacrificing tokens one at a time.'
  },
  pious: {
    id: 'pious', name: 'Pious', kind: 'permanent', icon: '☀',
    stats: { charisma: 2, arcana: 2 },
    sameOpinion: 18, likes: { honest: 14, loyal: 12, perfectionist: 10 }, dislikes: { sadistic: -28, greedy: -16, feral: -14 },
    general: 4,
    stressFit: ['lawful', 'honest'], stressClash: ['cruel', 'greedy'],
    flavor: 'Lectures everyone on the sacred beauty of the mana curve.'
  },
  stoic: {
    id: 'stoic', name: 'Stoic', kind: 'permanent', icon: '🗿',
    stats: { might: 2, arcana: 2, charisma: -1 },
    sameOpinion: 16, likes: { cautious: 14, perfectionist: 12 }, dislikes: { dramatic: -24, chaotic: -20 },
    general: 0,
    stressFit: ['cautious'], stressClash: ['chaotic'],
    flavor: 'Stares silently for four minutes, then says "Resolves."'
  },
  dramatic: {
    id: 'dramatic', name: 'Dramatic', kind: 'permanent', icon: '🎭',
    stats: { charisma: 3, cunning: -1 },
    sameOpinion: 14, likes: { chaotic: 14, arrogant: 8 }, dislikes: { stoic: -24, cautious: -12 },
    general: 3,
    stressFit: ['bold', 'chaotic'], stressClash: ['cautious'],
    flavor: 'Swishes an imaginary cape every time they tap for mana.'
  },
  humble: {
    id: 'humble', name: 'Humble', kind: 'permanent', icon: '🌱',
    stats: { charisma: 2, greed: -1 },
    sameOpinion: 16, likes: { generous: 15, honest: 14, loyal: 12 }, dislikes: { arrogant: -26, ambitious: -12 },
    general: 10,
    stressFit: ['humble', 'generous'], stressClash: ['ambitious'],
    flavor: 'Just happy to be included in the 99.'
  },
  arrogant: {
    id: 'arrogant', name: 'Arrogant', kind: 'permanent', icon: '👁',
    stats: { arcana: 3, might: 1, charisma: -2 },
    sameOpinion: -22, likes: { dramatic: 10, perfectionist: 10 }, dislikes: { humble: -12, feeble: -12 },
    general: -10,
    stressFit: ['ambitious'], stressClash: ['humble'],
    flavor: 'Believes the entire deck only exists to support their spotlight.'
  },
  feeble: {
    id: 'feeble', name: 'Feeble', kind: 'permanent', icon: '🥀',
    stats: { might: -3, arcana: 2 },
    sameOpinion: 14, likes: { pacifist: 14, generous: 12 }, dislikes: { bloodthirsty: -16 },
    general: 0,
    stressFit: ['cautious'], stressClash: ['bold'],
    flavor: 'Gets winded walking from the library to the battlefield.'
  },
  colossal: {
    id: 'colossal', name: 'Colossal', kind: 'permanent', icon: '⛰',
    stats: { might: 4, cunning: -2 },
    sameOpinion: 12, likes: { bloodthirsty: 10, stoic: 10 }, dislikes: { tiny: -8 },
    general: 2,
    stressFit: ['bold'], stressClash: ['scheming'],
    flavor: 'Keeps accidentally stepping on the Command Tower roof.'
  },
  tiny: {
    id: 'tiny', name: 'Tiny', kind: 'permanent', icon: '🐁',
    stats: { might: -2, cunning: 3 },
    sameOpinion: 18, likes: { hive_minded: 14, chaotic: 10 }, dislikes: { colossal: -10 },
    general: 4,
    stressFit: ['scheming', 'cautious'], stressClash: [],
    flavor: 'Uses a Sol Ring as a hula hoop.'
  },
  feral: {
    id: 'feral', name: 'Feral', kind: 'permanent', icon: '🐾',
    stats: { might: 3, arcana: -2, charisma: -2 },
    sameOpinion: 18, likes: { chaotic: 14, bloodthirsty: 12, reckless: 10 }, dislikes: { perfectionist: -20, pious: -14 },
    general: -6,
    stressFit: ['chaotic', 'bold'], stressClash: ['lawful'],
    flavor: 'Solved a diplomatic summit by chewing on the treaty.'
  },
  undying: {
    id: 'undying', name: 'Undying', kind: 'permanent', icon: '💀',
    stats: { might: 2, arcana: 1, charisma: -1 },
    sameOpinion: 16, likes: { sadistic: 10, stoic: 10 }, dislikes: { pious: -14 },
    general: -4,
    stressFit: [], stressClash: [],
    flavor: 'Keeps climbing back out of the graveyard to complain about snacks.'
  },
  hive_minded: {
    id: 'hive_minded', name: 'Swarm-Bonded', kind: 'permanent', icon: '🐝',
    stats: { charisma: 2, greed: 2 },
    sameOpinion: 26, likes: { loyal: 14, tiny: 12 }, dislikes: { arrogant: -18 },
    general: 4,
    stressFit: ['loyal'], stressClash: ['ambitious'],
    flavor: 'Has no concept of personal space; loves group hugs.'
  },

  // --- TEMPORARY TRAITS (COME AND GO!) ---
  summoning_sick: {
    id: 'summoning_sick', name: 'Summoning Sick', kind: 'temporary', tone: 'bad', icon: '🤢', defaultDuration: 2,
    stats: { might: -2, charisma: -1 }, general: 0,
    flavor: 'Still dizzy from entering the battlefield.'
  },
  tapped_out: {
    id: 'tapped_out', name: 'Tapped Out', kind: 'temporary', tone: 'bad', icon: '💤', defaultDuration: 2,
    stats: { might: -3, arcana: -2 }, general: -4,
    flavor: 'Lying sideways on the carpet, refusing to participate.'
  },
  mana_screwed: {
    id: 'mana_screwed', name: 'Mana-Screwed', kind: 'temporary', tone: 'bad', icon: '🏜', defaultDuration: 3,
    stats: { arcana: -2, greed: -2, charisma: -1 }, general: -6,
    flavor: 'Staring bitterly at two lands and a dream.'
  },
  mana_flooded: {
    id: 'mana_flooded', name: 'Mana-Flooded', kind: 'temporary', tone: 'neutral', icon: '🌊', defaultDuration: 3,
    stats: { greed: 3, cunning: -2 }, general: 0,
    flavor: 'Drowning in mana with literally nothing to cast.'
  },
  rhystic_cursed: {
    id: 'rhystic_cursed', name: 'Asking "Pay the 1?"', kind: 'temporary', tone: 'bad', icon: '📢', defaultDuration: 4,
    stats: { greed: 2, charisma: -3 }, general: -18,
    flavor: 'Follows everyone into the kitchen asking if they pay 1 mana.'
  },
  greaves_zoomies: {
    id: 'greaves_zoomies', name: 'Greaves Zoomies', kind: 'temporary', tone: 'good', icon: '⚡', defaultDuration: 4,
    stats: { might: 3, cunning: 2 }, general: -4,
    flavor: 'Sprinting through the halls at 3 AM in loud metal boots.'
  },
  skullclamped: {
    id: 'skullclamped', name: 'Skullclamped', kind: 'temporary', tone: 'bad', icon: '🪖', defaultDuration: 3,
    stats: { arcana: 3, might: -3 }, general: -5,
    flavor: 'Wearing a suspiciously tight helmet for "card advantage."'
  },
  inspiring_aura: {
    id: 'inspiring_aura', name: 'Main Character Aura', kind: 'temporary', tone: 'good', icon: '✨', defaultDuration: 4,
    stats: { charisma: 3, might: 1 }, general: 16,
    flavor: 'Radiating inexplicable foil-card charisma.'
  },
  turned_into_elk: {
    id: 'turned_into_elk', name: '3/3 Elk', kind: 'temporary', tone: 'bad', icon: '🦌', defaultDuration: 3,
    stats: { arcana: -3, charisma: -2, might: 1 }, general: -10,
    flavor: 'Lost all abilities and is currently chewing on a tapestry.'
  },
  on_fire: {
    id: 'on_fire', name: 'Mildly On Fire', kind: 'temporary', tone: 'bad', icon: '🔥', defaultDuration: 2,
    stats: { might: 2, arcana: -2, charisma: -2 }, general: -8,
    flavor: 'Running in circles; surprisingly intimidating.'
  },
  drunk_on_treasure: {
    id: 'drunk_on_treasure', name: 'Drunk on Treasure', kind: 'temporary', tone: 'good', icon: '🥂', defaultDuration: 3,
    stats: { charisma: 2, greed: 2, cunning: -2 }, general: 10,
    flavor: 'Tipping the castle staff in shiny gold tokens.'
  },
  boardwipe_paranoid: {
    id: 'boardwipe_paranoid', name: 'Boardwipe Paranoid', kind: 'temporary', tone: 'bad', icon: '👀', defaultDuration: 4,
    stats: { cunning: 3, charisma: -2 }, general: -10,
    flavor: 'Built a bunker beneath the Command Zone just in case.'
  },
  monologuing: {
    id: 'monologuing', name: 'Combo Monologuing', kind: 'temporary', tone: 'bad', icon: '🗣', defaultDuration: 3,
    stats: { arcana: 2, cunning: -2 }, general: -14,
    flavor: 'Explaining a 6-card infinite loop nobody asked about.'
  },
  goaded: {
    id: 'goaded', name: 'Goaded', kind: 'temporary', tone: 'neutral', icon: '😤', defaultDuration: 2,
    stats: { might: 3, cunning: -3 }, general: -6,
    flavor: 'Furious and legally obligated to swing at somebody.'
  },
  vibing: {
    id: 'vibing', name: 'Unbothered & Vibing', kind: 'temporary', tone: 'good', icon: '🌿', defaultDuration: 3,
    stats: { charisma: 2, arcana: 1 }, general: 12,
    flavor: 'Moisturized. Untapped. In their lane.'
  },
  reanimated_odor: {
    id: 'reanimated_odor', name: 'Graveyard Mulch', kind: 'temporary', tone: 'bad', icon: '🪦', defaultDuration: 3,
    stats: { might: 2, charisma: -2 }, general: -10,
    flavor: 'Freshly reanimated and trailing suspicious moss everywhere.'
  },
  hexproof_ego: {
    id: 'hexproof_ego', name: 'Hexproof Ego', kind: 'temporary', tone: 'good', icon: '🛡', defaultDuration: 4,
    stats: { charisma: 2, arcana: 2, cunning: -1 }, general: 6,
    flavor: 'Literally cannot be targeted by constructive criticism.'
  },
  overworked: {
    id: 'overworked', name: 'Carrying the Mana Base', kind: 'temporary', tone: 'bad', icon: '💦', defaultDuration: 3,
    stats: { greed: 2, might: -2, charisma: -1 }, general: -6,
    flavor: 'Tapped every single turn since Turn 1 and wants overtime pay.'
  }
};

export const PERM_TRAIT_POOL: string[] = Object.keys(TRAITS).filter(
  (k) => TRAITS[k].kind === 'permanent',
);
