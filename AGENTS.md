# Commander's Court — Agent Guidelines (`AGENTS.md`)

This file is the always-on project brief for AI coding agents working in `Khubilai/commanders-court`.

## Project Vision
**Commander's Court** is a Crusader Kings-inspired **Magic: The Gathering Commander** trait, opinion, and spell-event simulator. Players upload a Commander decklist (or choose a preset deck), play as their **Commander**, manage a living court of creature minions from their 99, and navigate funny, chaotic events driven by the non-creature spells in the deck.

For detailed mechanics, tone, and architecture, read `DESIGN.md`, and consult `LORE.md` for the Castle worldbuilding and card-to-wing design guardrails before designing new features.

## Architecture Overview
pnpm workspace monorepo deployed as a single full-stack Node.js web server (with Docker + SQLite):
- `packages/engine` (`@commanders-court/engine`) — Pure, UI-agnostic TypeScript simulation engine, MTG card library, traits, deck parser, opinion math, and spell events.
- `apps/api` (`@commanders-court/api`) — Node.js 22 + Hono + SQLite (`node:sqlite`) backend serving `/api/*` (Scryfall cache proxy, campaign saves, shareable Chronicles) and static web assets in production.
- `apps/web` (`@commanders-court/web`) — React 19 + TypeScript + Vite + Tailwind CSS v4 browser application.

## Where Current Goals Live
- **Active tasks & bugs**: Open GitHub Issues (`gh issue list -R Khubilai/commanders-court`)
- **Roadmap & release phases**: Issue `#7` (`Commander's Court Roadmap`) and GitHub Milestones (`v0.2`, `v0.3`, etc.)

## Non-Negotiable Product Guardrails
1. **Only Creature (Summon) spells belong in the Court**: Never classify Lands, Planeswalkers, non-creature Artifacts, non-creature Enchantments, Instants, or Sorceries as Court characters. Unknown cards default safely to Spell Events, never fake minions. For double-faced cards, check the front face.
2. **Authentic Magic mana symbols everywhere**: Always render proper SVG Magic mana symbols (White sun, Blue drop, Black skull, Red flame, Green tree, Colorless diamond, generic numeric circles)—never raw color letters like `R` or `(WUBG)` in the UI.
3. **Original card preview on hover**: Every mention or reference to a Magic card (in prose, Chronicle, events, roster, modals, spellbook, and deck review) must display the original Magic card image on hover, with a clean fallback frame while loading or offline.
4. **Clean, unobtrusive card art**: Use cropped card art (`art_crop`) as subtle banners and compact avatars with graceful SVG fallbacks—never broken image icons or noisy full-card clutter inline.
5. **Funny, dynamic tone**: Interactions between Commander and minions should feel alive, playful, and steeped in Commander table humor and Crusader Kings court drama.
6. **Self-contained browser web app + server**: Keep gameplay instant and client-side via `@commanders-court/engine`, backed by the lightweight Hono + SQLite server (runnable locally via `pnpm dev` or hosted in a single Docker container), with both dark and light themes working cleanly.
7. **Castle lore & wing consistency (`LORE.md`)**: Every deck inhabits the Commander's Castle—Creatures live in the Court, Instants/Sorceries belong in the Grand Library, Artifacts belong in the Treasury, Armory (Equipment), or Stables (Vehicles), Enchantments act as Castle Edicts/Wards/Tapestries, Lands form the Castle Grounds & Estates, and Planeswalkers stay in the Guest Wing. Anchor new UI spaces, mechanics, and event copy in these castle wings.

## Development & GitHub Workflow
- **Never push directly to `main`**: Always create a descriptive feature branch (e.g., `trait-editor`, `faction-wars`, `fix-parser`) off `main`.
- **Open a Pull Request** targeting `main` and include `Closes #<issue-number>` in the PR description when resolving an issue.
- **Verify before pushing**: Run `pnpm typecheck`, `pnpm test`, and `pnpm build` before opening or updating a PR.
- **Keep CSS Tailwind-v4 safe**: Never write unlayered `display` rules that override Tailwind's `.hidden` utility without an explicit `.hidden` rule.
