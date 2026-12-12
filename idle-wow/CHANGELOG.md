# Changelog

All notable changes to **Idle WoW** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

The version shown in the game footer comes from `js/version.js` — bump it
together with a new entry here.

## [Unreleased]

## [0.7.0] - 2026-12-12

### Added

- **Profession books are now usable.** The three unique books obtainable from
  the "Rascally Rodents" reward choice — *Mining for Dummies*, *Wild Harvest*,
  *Pelt Collecting for Beginners* — carry their real Wowhead Forever "Use"
  effect: reading a book consumes it, teaches the corresponding profession if
  not yet trained, then raises the skill by 2 (capped at 15, confirmed by the
  book tooltips). Books are not consumed when the skill is already at the cap
  or the profession is unavailable — the prototype only implements Mining, so
  the Skinning/Herbalism books show a disabled **Use** button with an
  explanatory tooltip.
- Professions data carries a `skillCap` field (Mining: 15).

### Changed

- Data file schema bumped to v6 (`use` on items, `skillCap` on professions).

## [0.6.1] - 2026-12-12

### Added

- **Quest 91745 "Mining Consultant"** is now implemented, with real Wowhead
  Forever values: level 3 (requires 1), offered by Brother Paxton, objective
  "Speak with Kelsey Fargo", reward 30 XP (+10 Stormwind reputation, recorded
  in data only — no reputation system yet). Wowhead places Kelsey Fargo
  outside the Echo Ridge Mine in Northshire Valley; the prototype keeps him
  at Northshire Abbey, where the talk objective completes (noted in
  `docs/TODO.md`).

### Changed

- `docs/TODO.md`: quest 91752 "The Big Picture" contents resolved from
  Wowhead (elite kill/collection inside the kobold mine) — still out of
  prototype scope, now documented instead of "unknown".

## [0.6.0] - 2026-12-12

### Added

- **Mining profession**: learn Mining from Kelsey Fargo, the Junior Mining
  Trainer (`<Junior Mining Trainer>`, Elwynn Forest), for free. Learned
  professions and their skill levels persist in the save.
- **Ore deposits**: a new "Ore Deposits" list in the location view — the
  Poor Copper Vein (no skill minimum) and the Copper Vein (Mining 1+), both
  with real Wowhead Forever loot tables (Copper Ore, Rough Stone, and the
  rare Pyrite/Malachite/Shadowgem/Tigerseye gems from the Copper Vein).
  Each deposit holds 3 charges per swing cycle, then depletes and respawns
  after ~2 minutes with a live countdown.
- **Mining skill**: one skill point per depleted deposit (cap 15), gated by
  a Mining Pick (sold by Brother Danil).
- Six sellable ore/gem items with real icons and sell prices.
- Data file bumped to version 5 (professions, ore nodes, 6 ore items,
  Kelsey Fargo, quest 91745 turn-in fixed to Kelsey Fargo); saves migrate
  to schema v3 (`professions` + `nodes` fields) — existing characters keep
  progress.

## [0.5.2] - 2026-12-12

### Changed

- **Mob list**: creatures are sorted by level (min, then max, then name),
  and mob names are colored by difficulty relative to the player's level,
  WoW-style: green (mob ≤ player level), yellow (1–2 levels above), red
  (3+ levels above), with a tooltip showing Easy/Normal/Dangerous.

## [0.5.1] - 2026-12-12

### Changed

- **Cache-busting**: CSS, JS, the data JSON, icons, and the location picture
  are requested with `?v=<version>` so browsers pick up new releases
  immediately instead of serving stale cached assets. Release checklist
  updated: bump the `?v=` strings in `index.html` together with
  `js/version.js` (icon/data/picture busters read `GAME_VERSION` at runtime
  and need no manual edit).

## [0.5.0] - 2026-12-12

### Added

- **Vendors**: Janos Hammerknuckle (weapons), Brother Danil (supplies), and
  two more Northshire shopkeepers with real inventories from Wowhead Forever
  (buy prices verbatim from the Forever "Cost" column). NPC pages show a
  "Browse wares" button for shopkeepers.
- **Buying & selling**: shop view with buy/sell lists, affordability and stack
  limits; sell prices from real item `sellprice` data. Quick-sell from the
  inventory too.
- **Equipment**: equip/unequip weapons, shields, and armor from the inventory
  (slot-based, level-gated). Weapon damage adds to combat hits; shield/armor
  points mitigate mob damage (capped at 30%).
- **Durability & repair**: equipped items can wear down when hit in combat
  (items at 0 durability give no bonuses); weaponmasters and armor vendors
  repair all gear for copper per point.
- **Real icons**: Wowhead item, skill, and class icons (`wow.zamimg.com`)
  downloaded to `assets/icons/` — shown in the header, combat overlay, shop,
  inventory, and trainer lists. No hotlinking, no runtime calls to Wowhead.
- **Real location picture**: photo of Northshire Abbey replaces the hand-crafted
  SVG.
- Data file bumped to version 4 (54 items with icon/cost/slot/durability data,
  vendor shop lists, `repairs` flags); saves migrate to schema v2
  (`equipment` + `durability` fields) — existing characters keep progress.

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