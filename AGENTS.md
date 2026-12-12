# Command Zone Court — Agent Guidelines (`AGENTS.md`)

This file is the always-on project brief for AI coding agents working in `Khubilai/commanders-court`.

## Project Vision
**Command Zone Court** is a Crusader Kings-inspired **Magic: The Gathering Commander** trait, opinion, and spell-event simulator. Players upload a Commander decklist (or choose a preset deck), play as their **Commander**, manage a living court of creature minions from their 99, and navigate funny, chaotic events driven by the non-creature spells in the deck.

For detailed mechanics, tone, and architecture, read `DESIGN.md` before designing new features.

## Where Current Goals Live
- **Active tasks & bugs**: Open GitHub Issues (`gh issue list -R Khubilai/commanders-court`)
- **Roadmap & release phases**: Issue `#7` (`[Project Plan] Command Zone Court Roadmap`) and GitHub Milestones (`v0.2`, `v0.3`, etc.)

## Non-Negotiable Product Guardrails
1. **Only Creature (Summon) spells belong in the Court**: Never classify Lands, Planeswalkers, non-creature Artifacts, non-creature Enchantments, Instants, or Sorceries as Court characters. Unknown cards default safely to Spell Events, never fake minions. For double-faced cards, check the front face.
2. **Authentic Magic mana symbols everywhere**: Always render proper SVG Magic mana symbols (White sun, Blue drop, Black skull, Red flame, Green tree, Colorless diamond, generic numeric circles)—never raw color letters like `R` or `(WUBG)` in the UI.
3. **Original card preview on hover**: Every mention or reference to a Magic card (in prose, Chronicle, events, roster, modals, spellbook, and deck review) must display the original Magic card image on hover, with a clean fallback frame while loading or offline.
4. **Clean, unobtrusive card art**: Use cropped card art (`art_crop`) as subtle banners and compact avatars with graceful SVG fallbacks—never broken image icons or noisy full-card clutter inline.
5. **Funny, dynamic tone**: Interactions between Commander and minions should feel alive, playful, and steeped in Commander table humor and Crusader Kings court drama.
6. **Zero-backend static app**: Keep the app runnable directly in a browser (double-click `index.html`, local static server, or GitHub Pages) with both dark and light themes working cleanly.

## Development & GitHub Workflow
- **Never push directly to `main`**: Always create a descriptive feature branch (e.g., `trait-editor`, `faction-wars`, `fix-parser`) off `main`.
- **Open a Pull Request** targeting `main` and include `Closes #<issue-number>` in the PR description when resolving an issue.
- **Verify before pushing**: Run JavaScript syntax checks and automated logic/DOM-ID checks on `index.html` (or test suite once modularized) before opening or updating a PR.
- **Keep `index.html` CSS Tailwind-v4 safe**: Never write unlayered `display` rules that override Tailwind's `.hidden` utility without an explicit `.hidden` rule.
