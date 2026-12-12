# Commander's Court

A Crusader Kings-inspired **Magic: The Gathering Commander** trait, opinion, and spell-event simulator.

Upload or paste any Commander decklist (Moxfield, Archidekt, MTGO, Arena, or CSV)—or jump straight into one of 4 preloaded decks—and step into your Commander's shoes while managing a lively, opinionated court of creatures from your 99.

## Features

- **Commander & Creature Court**: Your Commander is your playable character; every **Creature (Summon)** spell in the deck joins your court as a minion with its authentic Magic **Power & Toughness (`P/T`)** stats modified live by permanent and temporary traits.
- **Permanent & Temporary Traits**: Traits modify core stats and drive dynamic interpersonal chemistry (e.g., *Feeble*, *Greedy*, *Reckless*, *Perfectionist*, plus temporary conditions that come and go like *Asking "Pay the {1}?"*, *3/3 Elk*, *Skullclamped*, *Greaves Zoomies*, and *Boardwipe Paranoid*).
- **-100 to +100 Opinion System**: Every minion's opinion of you—and of their fellow creatures in the 99—is calculated live with an itemized Crusader Kings-style breakdown of tribal kinship, mana identity, trait clashes/synergies, court appointments, and recent memories.
- **Spells as Funny Dynamic Events**: Non-creature cards in your deck drive turn-by-turn narrative events featuring your minions, trait-unlocked choices, Stress checks, and autonomous court drama (gossip, feuds, gifts, and mutiny plots).
- **Scryfall Card Art, Hover Previews & Mana Symbols**: Displays cropped card art banners/avatars, authentic SVG Magic mana symbols, server-cached Scryfall card lookups, and pops up the original Magic card whenever you hover over any card mention or reference.

## Architecture

- **`packages/engine`** (`@commanders-court/engine`) — Pure TypeScript simulation engine, card library, traits, decklist parser, opinion calculator, and spell event generator.
- **`apps/api`** (`@commanders-court/api`) — Node.js 22 + Hono + SQLite backend providing `/api/health`, SQLite-cached `/api/cards/collection` Scryfall lookups, `/api/campaigns` saves, `/api/chronicles` exports, and static hosting for the built web app.
- **`apps/web`** (`@commanders-court/web`) — React 19 + TypeScript + Vite + Tailwind CSS v4 browser frontend.

## Running Locally

Requires **Node.js >= 22.13** and **pnpm**.

```bash
pnpm install
pnpm dev
```

- Frontend dev server: `http://localhost:5173` (proxies `/api/*` to the backend)
- API server: `http://localhost:3000`

### Production Build & Start

```bash
pnpm build
pnpm start
```

Then open `http://localhost:3000`.

### Tests & Typechecks

```bash
pnpm typecheck
pnpm test
```

## Hosting with Docker

Build and run as a single self-contained web server with persistent SQLite storage:

```bash
docker compose up -d --build
```

The server listens on port `3000` (configurable via `PORT`) and persists SQLite data in the `court_data` volume (`/data/commanders-court.db`).

## Hosting on GitHub Pages (Static Web App)

The repository includes `.github/workflows/deploy-pages.yml` to publish the client-side browser app automatically on every push to `main`:

1. In your GitHub repository, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main` (or trigger **Deploy to GitHub Pages** manually in the **Actions** tab).

Once deployed, open and bookmark `https://<your-username>.github.io/commanders-court/`. In static mode, the app automatically falls back to direct Scryfall API lookups without requiring a backend server.