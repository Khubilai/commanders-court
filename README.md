# Command Zone Court

A Crusader Kings-inspired **Magic: The Gathering Commander** trait, opinion, and spell-event simulator.

Upload or paste any Commander decklist (Moxfield, Archidekt, MTGO, Arena, or CSV)—or jump straight into one of 4 preloaded decks—and step into your Commander's shoes while managing a lively, opinionated court of creatures from your 99.

## Features

- **Commander & Creature Court**: Your Commander is your playable character; every **Creature (Summon)** spell in the deck joins your court as a minion with core statistics (`Might`, `Cunning`, `Charisma`, `Arcana`, `Greed`).
- **Permanent & Temporary Traits**: Traits modify core stats and drive dynamic interpersonal chemistry (e.g., *Feeble*, *Greedy*, *Reckless*, *Perfectionist*, plus temporary conditions that come and go like *Asking "Pay the {1}?"*, *3/3 Elk*, *Skullclamped*, *Greaves Zoomies*, and *Boardwipe Paranoid*).
- **-100 to +100 Opinion System**: Every minion's opinion of you—and of their fellow creatures in the 99—is calculated live with an itemized Crusader Kings-style breakdown of tribal kinship, mana identity, trait clashes/synergies, court appointments, and recent memories.
- **Spells as Funny Dynamic Events**: Non-creature cards in your deck drive turn-by-turn narrative events featuring your minions, trait-unlocked choices, Stress checks, and autonomous court drama (gossip, feuds, gifts, and mutiny plots).
- **Scryfall Card Art, Hover Previews & Mana Symbols**: Displays cropped card art banners/avatars, authentic SVG Magic mana symbols, and pops up the original Magic card whenever you hover over any card mention or reference.

## Running Locally

Zero build step and zero backend required:

1. **Open directly**: Double-click `index.html` in any modern browser, **or**
2. **Serve locally**:
   ```bash
   python3 -m http.server 8000
   ```
   Then open `http://localhost:8000`.

## Hosting on GitHub Pages

1. Go to **Settings → Pages** in this repository.
2. Under **Build and deployment**, select **Deploy from a branch**, pick `main` and `/ (root)`, and click **Save**.