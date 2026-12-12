# Commander's Court — Game Design & Architecture (`DESIGN.md`)

## 1. Core Fantasy & Tone
What if your Magic: The Gathering Commander deck actually lived together in the Command Tower like a dysfunctional Crusader Kings court?

- **You** are the **Commander** of the deck.
- **Every Creature (Summon) card** in the 99 is a distinct character with stats, permanent personality traits, temporary conditions, friendships, rivalries, and an opinion of you from **`-100` to `+100`**.
- **Every Non-Creature card** in the deck (Instants, Sorceries, Artifacts, Enchantments, Planeswalkers, non-basic Lands) becomes the seed for **funny, dynamic events** starring your Commander and minions.
- **Tone**: Lighthearted, witty, character-driven, and packed with Commander table inside jokes (*"Do you pay the {1}?"*, Turn-1 *Sol Ring* jealousy, *Skullclamp* "mandatory safety helmets", *Swords to Plowshares* turnip farms, *3/3 Elk* transformations, boardwipe paranoia).

---

## 2. Deck Ingestion & Card Classification
Players can play 4 preloaded decks or upload/paste any Commander decklist (Moxfield, Archidekt, MTGO, Arena, EDHREC text, or CSV).

- **Commander**: Auto-detected via `*CMDR*`, `Commander:` header, or Legendary Creature status, and changeable in the Deck Review step.
- **Court Minions (Creatures Only)**: Strictly front-face `Creature` cards. Misclassified obscure cards can be moved to the Spellbook in the Deck Review step or live inside the Minion Inspector modal.
- **Spellbook (Event Pool)**: All non-creature, non-basic-land cards in the deck.
- **Scryfall Enrichment**: Optionally queries Scryfall's `/cards/collection` API for exact `type_line`, `mana_cost`, `color_identity`, power/toughness, `art_crop`, and `normal` card scans, with a ~295-card built-in staple database and strict whole-word heuristic fallback when offline.

---

## 3. Core Statistics, Authority & Stress
Every Commander and Creature has **5 Core Statistics** (base values modified live by permanent and temporary traits):
- **Might** — Combat prowess, courtyard sparring, and intimidation
- **Cunning** — Intrigue, gossip, schemes, and counter-plotting
- **Charisma** — Table politics, banter, and rallying the 99
- **Arcana** — Spellcraft, rules mastery, and weird stack interactions
- **Greed** — Mana ramp, Treasure hoarding, and squeezing value

The Commander also tracks two vital gauges:
- **Authority (`0–100`)**: Grip on the Command Zone. At `0`, the 99 stage a mutiny.
- **Stress (`0–100`)**: Crusader Kings-style stress meter. Choices that contradict your Commander's permanent traits add Stress; choices matching your traits relieve Stress. High Stress triggers funny **Stress Breaks** that grant temporary coping traits.

---

## 4. Trait System (Permanent & Temporary)
- **Permanent Traits** (24+): Lifelong personality and physical traits (e.g., *Feeble* `-3 Might / +2 Arcana`, *Greedy*, *Generous*, *Reckless*, *Cautious*, *Perfectionist*, *Chaotic*, *Ambitious*, *Loyal*, *Swarm-Bonded*). Each defines:
  - Stat modifiers
  - Same-trait opinion bonus/penalty (e.g., two *Chaotic* cards love each other; two *Ambitious* cards compete for the Command Zone)
  - Cross-trait likes and clashes
  - General opinion modifier & Stress alignment tags
- **Temporary Traits** (18+): Conditions with turn countdowns that come and go from events, actions, and stress breaks (e.g., *Summoning Sick*, *Tapped Out*, *Asking "Pay the {1}?"*, *Greaves Zoomies*, *Skullclamped*, *3/3 Elk*, *Drunk on Treasure*, *Unbothered & Vibing*).

---

## 5. Opinion System (`-100` to `+100`)
Every minion's opinion of the Commander is recalculated live and shown with a **fully transparent itemized breakdown**:
1. **Tribal Kinship** (shared creature subtype or vocation)
2. **Mana Identity Harmony** (shared vs. off-color mana)
3. **Permanent Trait Chemistry** (minion traits judging Commander traits)
4. **Commander General & Temporary Modifiers**
5. **Minion Temporary Conditions**
6. **Court Appointments** (*Right-Hand Lieutenant*, *Court Jester*, *Designated Skullclamp Volunteer*)
7. **Decaying Memories** from direct interactions and Spell Events
8. **Commander Authority** (awe or contempt)

Minions also hold **trait-driven opinions of each other**, powering autonomous breakroom friendships, petty feuds, and future faction wars.

---

## 6. Turn Loop & Living World
Each turn the player has **2 Action Points (AP)** plus an active **Spell Event**:
- **Resolve the Spell Event**: Signature events for iconic Commander staples + procedural archetype events for any spell in Magic, featuring trait- and stat-unlocked bonus choices.
- **Interact Directly**: `Banter` (Charisma), `Bribe` (Greed), `Spar` (Might), `Gossip` (Cunning), assign Court Offices, bench hostile minions to the Sideboard, or use Commander self-actions (*Rally the 99*, *De-Stress*).
- **Advance Turn Tick**: Temporary traits and memories decay, Court Offices trigger passive effects, minions autonomously bond or feud, devoted minions bring gifts, and hostile minions (`<= -35` opinion) hatch and advance mutiny plots.

---

## 7. Visual & Technical Standards
- **Card Art**: Subtle `art_crop` banners (Commander Sheet, Spell Event header, Minion Modal) and compact avatars (Roster, Spellbook, Featuring chips, Review list) backed by procedural color-identity SVG illustrations so broken image icons never appear.
- **Hover Previews**: Any card mention in prose or UI shows a floating preview of the original Scryfall card (`version=normal`) with instant repeat-hover caching.
- **Mana Symbols**: Custom inline SVG mana pips for `W`, `U`, `B`, `R`, `G`, `C`, and generic numerals.
- **Architecture**: Full-stack TypeScript monorepo managed with `pnpm` workspaces and packaged as a single self-contained Docker server:
  - `packages/engine` (`@commanders-court/engine`): Pure, UI-agnostic TypeScript simulation engine (traits, ~295-card staple DB, decklist parser, opinion math, turn loop, signature & procedural spell events) with Vitest tests.
  - `apps/api` (`@commanders-court/api`): Node.js 22 + Hono + SQLite (`node:sqlite`) backend providing `/api/health`, SQLite-cached `/api/cards/collection` Scryfall proxy, `/api/campaigns` persistence, `/api/chronicles` sharing, and production static serving of the web app.
  - `apps/web` (`@commanders-court/web`): React 19 + TypeScript + Vite + Tailwind CSS v4 frontend (Phase 1 hosts the full court UI via `@commanders-court/engine` inside the React shell, ready for incremental React component migration in Phase 2).

