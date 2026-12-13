# Commander's Court — Lore & Worldbuilding Guardrails (`LORE.md`)

This document defines the canonical setting and spatial lore for **Commander's Court**. Use it as a design guardrail whenever designing new UI spaces, game mechanics, spell events, or flavor text.

---

## 1. Core Premise
- **The Setting**: The entire 100-card Commander deck inhabits a single **Castle** (the Commander's Keep) and its surrounding estate.
- **The Player**: You are the **Commander**—the Sovereign of the Castle, ruling from the **Throne Room** (the Command Zone).
- **The Tone**: *Crusader Kings* palace intrigue meets Friday-night Commander table humor. Every card in the 99 exists physically or politically somewhere inside the castle or on its grounds.

---

## 2. Castle Geography (Card Type → Castle Wing)

Every Magic card type has a clear physical home and narrative role in the castle:

| Magic Card Type | Castle Wing / Space | Lore Role | Design Rule |
| :--- | :--- | :--- | :--- |
| **Commander** | **Throne Room** *(Command Zone)* | The Sovereign | Where decrees are issued, audiences are held, and Authority & Stress are felt. |
| **Creatures** *(incl. Artifact & Enchantment Creatures)* | **Great Hall & Living Quarters** *(The Court)* | Vassals, courtiers, guards, and schemers | The **only** sentient court members with opinions, traits, court offices, and relationships. |
| **Instants & Sorceries** | **The Grand Library** *(Arcane Archive)* | Tomes, scrolls, rituals, and forbidden spells | Shelved in the library; events happen when spells are cast, studied, or mishandled. |
| **Artifacts — General / Mana / Treasure** | **The Treasury / Vault** | Relics, wealth, curios, and power sources | Hoarded, audited, bribed with, or fought over by greedy courtiers (*Sol Ring*, signets, relics). |
| **Artifacts — Equipment** | **The Armory** | Weapons, armor, and gear | Racked and maintained until issued to (or stolen by) a minion (*Lightning Greaves*, *Skullclamp*). |
| **Artifacts — Vehicles** | **The Stables / Carriage House** | Mounts, war machines, and vessels | Parked in the outer yard waiting for courtiers to crew them. |
| **Enchantments** *(Global / Auras / Sagas)* | **Castle Edicts, Wards & Tapestries** *(Sanctum / Hall Walls)* | Standing laws, magical wards, curses, and murals | House rules woven into the keep (*Rhystic Study* tax notices, *Propaganda* toll gates, *Sagas* as tapestries). |
| **Lands** *(Basic & Utility)* | **The Castle Grounds & Estates** | Surrounding realm, mana veins, and outer holdings | Basics are the countryside and supply lines; non-basic utility lands are notable landmarks on the estate (*Reliquary Tower*, *Bojuka Bog*). |
| **Planeswalkers** | **The Guest Wing** *(Ambassador's Quarters)* | Visiting VIPs & foreign dignitaries | Influential guests who trigger politics and favors, **not** permanent vassals or court minions. |

### Castle Zones (Game Zone → Castle Space)
For mechanics involving cards moving between zones:
- **Maybeboard** → **The Maybe Castle** *(The Guest House)* — a cozy neighboring annex across the courtyard where prospective cards stay while auditioning for a spot in the main 99
- **Sideboard / Benched Minions** → **The Dungeons / Time-Out Barracks** (where benched or mutinous minions cool off)
- **Graveyard** → **The Crypts / Catacombs** (where fallen creatures rest—until necromancy drags them back upstairs)
- **Exile** → **Banishment Beyond the Drawbridge** (or the Turnip Farm, in *Swords to Plowshares*' case)

---

## 3. Design Guardrails (Checklist for New Features & Events)

1. **Diegetic Framing First**: Name UI tabs, panels, and event settings after the castle wings (*Court*, *Library*, *Treasury*, *Armory*, *Grounds*, *Guest Wing*, *Maybe Castle*) rather than abstract menu jargon wherever it fits naturally.
2. **Cards Stay in Their Wing's Role**:
   - Never treat non-creatures as sentient courtiers (reinforces Guardrail #1 in `AGENTS.md`).
   - Artifacts are physical objects stored in the Treasury, Armory, or Stables—never talking minions—unless they are Artifact Creatures.
   - Planeswalkers are visiting guests in the Guest Wing, never underlings on the court roster.
   - Instants and Sorceries are books, scrolls, and decrees pulled from the Library.
3. **Events Happen *In* the Castle**: Event prose and choices should feel grounded in castle life—a minion sneaking into the Armory for *Lightning Greaves*, someone knocking a *Cyclonic Rift* scroll off a Library shelf, or courtiers squabbling over *Sol Ring* custody in the Treasury.
4. **Deck Identity Flavors the Architecture**: The castle's aesthetic and flavor text can reflect the Commander's color identity and deck theme (e.g., an ivory Azorius citadel, a gothic vampire keep, an overgrown Golgari fortress, a chaotic goblin fort), while keeping the same core wings consistent across all decks.
5. **Dual-Typed Cards Follow Priority**: If a card is a Creature *and* another type (e.g., Artifact Creature or Enchantment Creature), it lives in **The Court** as a character, with flavor nods to the Armory, Treasury, or Sanctum.
