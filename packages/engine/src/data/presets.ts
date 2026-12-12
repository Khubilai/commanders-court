import type { PresetDeck } from '../types.js';

export const PRESET_DECKS: Record<string, PresetDeck> = {
  krenko: {
    name: "Krenko's Goblin Workplace Violations",
    commander: 'Krenko, Mob Boss',
    creatures: [
      'Dockside Extortionist', 'Skirk Prospector', 'Goblin Matron', 'Muxus, Goblin Grandee',
      'Squee, the Immortal', 'Witty Roastmaster', 'Goblin Chieftain', 'Goblin Warchief',
      'Goblin Trashmaster', 'Pashalik Mons', 'Conspicuous Snoop', 'Goblin Sharpshooter',
    ],
    spells: [
      'Sol Ring', 'Skullclamp', 'Lightning Greaves', 'Goblin Bombardment',
      'Impact Tremors', 'Chaos Warp', 'Blasphemous Act', 'Shared Animosity',
      'Brightstone Ritual', "Krenko's Command", 'Vandalblast', 'Command Tower',
    ],
  },
  atraxa: {
    name: "Atraxa's Aggressive Counter Bureaucracy",
    commander: "Atraxa, Praetors' Voice",
    creatures: [
      'Deepglow Skate', 'Vorinclex, Monstrous Raider', 'Eternal Witness', 'Birds of Paradise',
      'Tekuthal, Inquiry Dominus', 'Corpsejack Menace', 'Ezuri, Stalker of Spheres',
      'Fathom Mage', 'Master Biomancer', 'Esper Sentinel', 'Flux Channeler', 'Bloom Tender',
    ],
    spells: [
      'Sol Ring', 'Rhystic Study', 'Doubling Season', 'Cyclonic Rift',
      'Swords to Plowshares', 'Smothering Tithe', 'Demonic Tutor', "Teferi's Protection",
      'Cultivate', 'Oko, Thief of Crowns', 'Counterspell', 'Command Tower',
    ],
  },
  edgar: {
    name: "Edgar Markov's Dysfunctional Dinner Party",
    commander: 'Edgar Markov',
    creatures: [
      'Blood Artist', 'Falkenrath Aristocrat', 'Vampire Nighthawk', 'Olivia Voldaren',
      'Cordial Vampire', 'Captivating Vampire', 'Stromkirk Captain', 'Elenda, the Dusk Rose',
      'Vito, Thorn of the Dusk Rose', 'Malakir Bloodwitch', 'Drana, Liberator of Malakir', 'Solemn Simulacrum',
    ],
    spells: [
      'Sol Ring', 'Sanguine Bond', 'Exquisite Blood', 'Skullclamp',
      'Swords to Plowshares', 'Smothering Tithe', 'Demonic Tutor', 'Boros Charm',
      'Feast of Blood', 'Lightning Greaves', 'Black Market Connections', 'Sorin, Imperious Bloodlord',
    ],
  },
  chatterfang: {
    name: "Chatterfang's Woodland Uprising",
    commander: 'Chatterfang, Squirrel General',
    creatures: [
      'Toski, Bearer of Secrets', 'Scute Swarm', 'Tireless Provisioner', 'Pitiless Plunderer',
      'Zulaport Cutthroat', 'Avenger of Zendikar', 'Craterhoof Behemoth', 'Ravenous Squirrel',
      'Deep Forest Hermit', 'Squirrel Sovereign', 'Llanowar Elves', 'Sakura-Tribe Elder',
    ],
    spells: [
      'Sol Ring', 'Skullclamp', 'Parallel Lives', 'Doubling Season',
      'Beast Within', 'Heroic Intervention', 'Cultivate', "Assassin's Trophy",
      'Chatterstorm', 'Village Rites', 'Sylvan Library', 'Command Tower',
    ],
  },
};
