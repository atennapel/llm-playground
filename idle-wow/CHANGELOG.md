# Changelog

All notable changes to **Idle WoW** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

The version shown in the game footer comes from `js/version.js` — bump it
together with a new entry here.

## [Unreleased]

## [0.4.0] - 2026-12-12

### Added

- Version number displayed in the page footer, linked to this changelog
  (single source of truth: `js/version.js`).
- This changelog file.

## [0.3.0] - 2026-12-12

### Added

- **Character creation**: on first start (and for saves migrated without a
  class) the player enters a name, picks a gender, and selects a class.
- **Class system** (Warrior): data-driven classes with icon, resource, and
  starting skills; the player's name/class show in the header.
- **Skills**: 8 Warrior skills (Heroic Strike, Battle Shout, Rend, Charge,
  Thunder Clap, Hamstring, Sunder Armor, Demoralizing Shout) with icons,
  level requirements, rage costs, and trainer prices.
- **Tick-based combat**: fights advance in interactive sessions — Rage builds
  on auto-attacks and is spent on skills between blows (buffs, bleeds, stuns,
  slows, sunder). Fast-forward toggle, Withdraw keeps session HP.
- **Trainer shop**: Khelden Bremen trains Warriors; skills can be bought with
  copper, gated by level and affordability.
- **Location picture**: hand-crafted SVG of Northshire Abbey at dusk.
- Data file bumped to version 3 (classes, skills, `trainsClass` linkage);
  old saves are migrated and re-prompt for class selection.

## [0.2.0] - 2026-12-12

### Added

- "Last event" banner pinned at the top of the screen, color-matched to the
  log entry.
- Combat overlay with animated HP bars and a staged hit feed
  (respects `prefers-reduced-motion`).

## [0.1.0] - 2026-12-12

### Added

- Initial prototype: **Northshire Abbey** (Elwynn Forest) with real NPC, mob,
  quest, and item data extracted from [wowhead.com/forever](https://www.wowhead.com/forever).
- Location view (NPCs, mobs, exits), NPC dialog, quest accept/turn-in with
  kill/collect/talk objectives, XP/leveling, loot, money, inventory, rest.
- Persistence via `localStorage` (`idlewow.save.v1`) with save/load/reset.
- Static site (HTML + CSS + vanilla JS) hosted on GitHub Pages from `main`.

[Unreleased]: https://github.com/atennapel/llm-playground/compare/main...HEAD