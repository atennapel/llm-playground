# Idle WoW — Prototype Specification

**Status:** Draft v1
**Date:** 2026-02-05
**Source idea:** [`docs/idea.md`](idea.md)

An idle version of *World of Warcraft Forever*. The prototype contains a single
location — **Northshire Abbey** (Elwynn Forest) — with real NPC, mob, and quest
data sourced from [wowhead.com/forever](https://www.wowhead.com/forever).

---

## 1. Overview

The player stands in a location and sees a list of the NPCs and mobs present.
They click an NPC to talk to them and accept quests. They click a mob to fight
it, gaining XP and items. Each location has exits to other locations.

The prototype implements the core loop for Northshire Abbey only:

1. Browse the NPCs and mobs at the location.
2. Talk to NPCs, accept and turn in quests.
3. Fight mobs to gain XP, levels, money, and items.
4. Track quest objectives (kills / collections / talks) and complete the
   Northshire quest chain.
5. Progress persists in `localStorage`.

The game is text- and button-based. Combat uses a brief overlay with animated
HP bars and a staged hit feed (added 2026-12-12; respects `prefers-reduced-motion`).

## 2. Goals and non-goals

### Goals (prototype)

- One playable location: Northshire Abbey.
- Real data from Wowhead Forever: NPCs (with quests), mobs (levels, health),
  quests (objectives, XP, money, item rewards), items.
- Core loop: talk → accept quest → fight mobs → complete objectives → turn in.
- Player progression: XP, levels, health, money, inventory.
- Quest tracking with live objective progress.
- Save/load via `localStorage`.
- Static site: HTML + CSS + vanilla JS, hosted on GitHub Pages from `main`,
  entry point `idle-wow/index.html`.

### Non-goals (prototype) — future work

- **Idle/offline mechanics** (auto-repeat combat, offline progress, mob respawn
  timers). The prototype is click-driven; the data model and architecture leave
  room for these later.
- Other locations/zones (exits are shown but locked).
- Vendors/shops, trainers, repair, spirit healing services (NPCs exist in data
  and are talkable, but their services are not implemented).
- Animations, sound, art assets (text only).
- Accounts, servers, multiplayer, analytics.
- Class system (the player is classless; class-letter quests are data-only).

## 3. Data source: Wowhead Forever

All game data is sourced from **https://www.wowhead.com/forever** (WoW Forever
private-server database). Northshire Abbey is not a separate zone on Wowhead
Forever — it is part of **Elwynn Forest (zone id 12)**; the abbey's NPCs are
identified by map coordinates (cluster at roughly x 47–52, y 39–43).

### Extraction notes (verified 2026-02)

The site is JavaScript-rendered behind an AWS WAF. Plain `fetch`/scrapers are
blocked; a real browser session is required. The following data is embedded in
server-rendered HTML and can be extracted from a browser session:

| Data | Where | Format |
|---|---|---|
| Friendly NPCs (quest givers, trainers, vendors, repairers, innkeepers, spirit healers) with map coords and quest lists | Zone page `…/forever/zone=12/elwynn-forest` | `var mapShowObject = new ShowOnMap({...})` (~42 KB JSON), grouped by category (`alliancequests`, `trainer`, `vendor`, `repair`, …) |
| All NPCs/mobs in zone (284 for Elwynn) with id, name, min/max level, reaction, type | Same zone page | `Listview` component `data: [...]` array (entries with `classification`, `displayName`, `id`, `location`, `maxlevel`, `minlevel`, `react`, `type`) |
| Quests offered by an NPC (id, name, level, reqlevel, XP, money, item reward choices) | NPC page `…/forever/npc=<id>` | `Listview` with `name: WH.TERMS.starts` and `data: [...]` |
| Creature health | Creature NPC page | Injected line `Health: <n>` (e.g. Kobold Vermin = 55) |
| Quest objectives/rewards summary | Quest page `…/forever/quest=<id>` | `<meta name="description">` (e.g. "Kill 10 Kobold Vermin, then return to Marshal McBride… +100 reputation with Stormwind") and `Listview` blocks |
| Item names/qualities | Any page with items | `WH.Gatherer.addData(3, 16, {...})` blocks (id → `name_enus`, `quality`, `icon`, …) |

**Extraction is a one-time, offline process.** The game never calls Wowhead at
runtime (WAF + CORS). Extracted data is committed to the repo as static JSON.
Beware of WAF rate-limiting: space out requests and prefer direct page loads.

> Data is © Blizzard Entertainment via Wowhead. Fan project, non-commercial.

## 4. Prototype scope: Northshire Abbey

One location, `northshire-abbey`, containing:

- **8 quest givers** (Marshal McBride, Deputy Willem, Eagan Peltskinner,
  Brother Paxton, Priestess Anetta, Drusilla La Salle, Milly Osworth, Tordrin
  Sternblade),
- **trainers** (Khelden Bremen, Llane Beshere, Jorik Kerridan, Brother Sammuel,
  Riley Peltskinner, Nancy Songflower) and **vendors/repairers** (Janos
  Hammerknuckle, Brother Danil, Dermot Johns, Godric Rothgar, Dane Winslow) —
  talkable, services not implemented,
- **mobs** of the Northshire valley: kobolds (Vermin, Worker, Laborer, Miner),
  Timber Wolves, Forest Spiders, Defias Thugs, and the quest-target elite
  Garrick Padfoot,
- **8 implemented quests** forming the Northshire chain (see §9.3),
- **exits** to future locations (Northshire Valley, Goldshire, …), shown but
  locked.

Fiction note: the abbey "location" includes the surrounding valley where the
kobolds and wolves roam, consistent with the quests (given at the abbey,
completed in the valley).

## 5. Game mechanics

### 5.1 Location view

The main screen shows:

- Player status bar: level, HP, XP (current/needed), money.
- Location name + flavor description.
- **People** list: every friendly NPC with a `[Talk]` button.
- **Creatures** list: every mob with level range, health, and a `[Fight]`
  button.
- **Exits**: buttons; locked ones are disabled with a "(locked)" hint.
- Action bar: `[Quest Log]`, `[Inventory]`, `[Rest]`.
- Log area: scrolling text log of combat results, dialog, and events.

### 5.2 Talking to NPCs

Clicking `[Talk]` opens the NPC panel:

- NPC name, title (e.g. `<Quest Giver>`), and flavor dialogue (static text from
  data).
- Their quest list:
  - **Available** quest (not yet accepted, level requirement met): shows name,
    level, objective summary, and an `[Accept]` button.
  - **Active** quest: shows objective progress (e.g. "Kobold Vermin 7/10").
  - **Ready** quest (objectives complete, not yet turned in): shows
    `[Turn In]`.
  - Quests above the player's level are shown grayed out with the level
    requirement.
- `[Back]` returns to the location view.

Talk-type objectives ("Speak with X") complete automatically when the player
opens the dialog with the target NPC.

### 5.3 Quests

Quest lifecycle: `available → active → ready → completed`.

- A quest has 1+ objectives of three types:
  - `kill` — kill N of mob X (progresses during combat).
  - `collect` — loot N of item X (progresses on drop).
  - `talk` — speak with NPC X (progresses on dialog open).
- All objectives must be complete for the quest to become `ready`.
- Turning in grants XP, money, and (if present) a **reward choice**: the player
  picks one item from the choice list via buttons.
- Only one instance of each quest exists (no repeats).
- Quests with objectives that require leaving the prototype area (e.g. "Report
  to Goldshire") are included in data but flagged `implemented: false` and not
  offered.

### 5.4 Combat

Clicking `[Fight]` on a mob resolves combat **instantly** (no animations) and
appends a round-by-round text log:

1. Player strikes first. Each round: player deals
   `dmg = (6 + 2×playerLevel) + rand(0..4)`; then the mob deals
   `dmg = mobDamage + rand(0..2)`.
2. Combat ends when a combatant reaches 0 HP, or after 12 rounds (player
   withdraws = defeat).
3. **Victory:** gain XP and loot (see 5.5); mob is "defeated" (mobs are
   infinitely available in the prototype — no respawn timers).
4. **Defeat:** player retreats; HP is set to 25% of max. Log: "You are badly
   wounded and retreat…"

Initial formulas (tunable constants in one config block):

| Quantity | Formula | Example |
|---|---|---|
| Player max HP | `100 + 10×(level−1)` | Lv1 = 100 |
| Player damage | `(6 + 2×level) + rand(0..4)` | Lv1 = 8–12 |
| Mob health | from data where known (Kobold Vermin = 55); else `25 + 15×maxLevel` | Kobold Worker (lv3) ≈ 70 |
| Mob damage | `2 + maxLevel + rand(0..2)` | Vermin = 4–6 |
| Mob XP | `15 × maxLevel`; ×0.25 (gray) if `playerLevel > maxLevel + 3` | Vermin = 30 |

Neutral mobs (Timber Wolf) can be attacked; attacking makes them hostile
(flavor only — same combat rules).

### 5.5 Loot, money, and inventory

- Each mob has a loot table: `{ item, chance, min, max }` entries plus a money
  drop range (copper).
- Quest-item drops are tuned so the expected kills per objective are reasonable
  (~1.5–2× the required count; e.g. 40–60% chance per kill for quest mobs).
- Loot goes directly to the inventory; `collect` objectives progress
  automatically.
- Inventory view lists items with quantities. Quest items are marked. (No
  equipment/use in the prototype.)
- Money is accumulated; shown in copper/silver/gold (100c = 1s, 100s = 1g).

### 5.6 Leveling

- XP threshold to go from level L to L+1: `200 × L` (Lv1→2: 200, Lv2→3: 400,
  …). Tunable.
- On level up: full HP restore, max HP +10, damage +2 (per §5.4 formulas).
- Level-up is logged.

### 5.7 Rest and recovery

`[Rest]` at the abbey restores HP to max, free and unlimited (the prototype has
no death penalty beyond the 25% HP retreat rule).

### 5.8 Exits

Exits are data-driven (`{ to, name, unlocked }`). In the prototype all exits
are `unlocked: false` and render as disabled buttons. Future milestones add
locations by unlocking exits and adding location data.

## 6. Data model

All static data lives in `data/northshire-abbey.json` (one file per location;
future locations add files). Loaded once at startup via `fetch`.

```jsonc
{
  "version": 1,
  "source": "https://www.wowhead.com/forever",
  "location": {
    "id": "northshire-abbey",
    "name": "Northshire Abbey",
    "zone": "Elwynn Forest",
    "wowheadZoneId": 12,
    "description": "The abbey of Northshire stands quiet above the valley, while kobolds raid the fields below.",
    "exits": [
      { "to": "northshire-valley", "name": "Northshire Valley", "unlocked": false },
      { "to": "goldshire", "name": "Goldshire", "unlocked": false }
    ]
  },
  "npcs": [ /* see 6.1 */ ],
  "mobs": [ /* see 6.2 */ ],
  "quests": [ /* see 6.3 */ ],
  "items": [ /* see 6.4 */ ]
}
```

### 6.1 NPC

```jsonc
{
  "wowheadId": 197,              // id on wowhead.com/forever
  "name": "Marshal McBride",
  "title": null,                 // e.g. "Weaponsmith"
  "type": "questgiver",          // questgiver | trainer | vendor | repairer | spirithealer | neutral
  "coords": [48.8, 41.6],        // Wowhead map coords (flavor/reference only)
  "dialogue": "The kobolds grow bolder by the day…",  // static flavor
  "questIds": [7, 15, 21, 54, 91758, 96627],
  "implemented": true            // false => shown but no interactions beyond dialogue
}
```

### 6.2 Mob

```jsonc
{
  "wowheadId": 6,
  "name": "Kobold Vermin",
  "minLevel": 1,
  "maxLevel": 2,
  "react": "hostile",            // hostile | neutral
  "health": 55,                  // from Wowhead creature page; formula fallback otherwise
  "xp": 30,                      // precomputed = 15 × maxLevel (see §5.4)
  "moneyDrop": [0, 3],           // copper range
  "loot": [
    { "item": "melted-candle", "chance": 0.10, "min": 1, "max": 1 },
    { "item": "tough-wolf-meat", "chance": 0.0, "min": 0, "max": 0 }  // quest items only on their mobs
  ]
}
```

### 6.3 Quest

```jsonc
{
  "id": 7,                       // Wowhead Forever quest id
  "name": "Kobold Camp Cleanup",
  "level": 2,
  "reqLevel": 1,
  "giver": 197,                  // npc.wowheadId who offers it
  "turnIn": 197,                 // npc.wowheadId it is turned in to
  "xp": 170,
  "money": 25,                   // copper
  "reputation": { "stormwind": 100 },   // flavor; not implemented
  "itemChoices": null,           // or [[<itemId>, <count>], …] — player picks one
  "objectives": [
    { "type": "kill", "target": 6, "count": 10 },     // target = mob.wowheadId
    { "type": "talk", "target": 197 }                 // target = npc.wowheadId
  ],
  "summary": "Kill 10 Kobold Vermin, then return to Marshal McBride.",
  "implemented": true
}
```

### 6.4 Item

Item keys are **string slugs** used consistently across loot tables,
`itemChoices`, and the inventory. Wowhead numeric ids are kept as metadata when
known; quest items whose Wowhead ids are not yet resolved use their slug only
(TODO in extraction milestone — see §10).

```jsonc
{
  "key": "tough-wolf-meat",      // unique slug
  "wowheadId": null,             // numeric id when resolved
  "name": "Tough Wolf Meat",
  "quality": 1,                  // 1 common … 5 epic (Wowhead quality scale)
  "type": "quest"                // quest | junk | token | reward
}
```

### 6.5 Save game (`localStorage`)

Key: `idlewow.save.v1`. Value (JSON):

```jsonc
{
  "version": 1,
  "savedAt": 1770000000000,
  "player": {
    "level": 1,
    "xp": 0,
    "hp": 100,
    "money": 0,                  // copper
    "inventory": { "melted-candle": 2 },
    "location": "northshire-abbey"
  },
  "quests": {
    "7": { "state": "active", "progress": { "kill:6": 3 } }
    // state: active | ready ; completed quests move to:
  },
  "completedQuests": [783],
  "stats": { "kills": 12, "defeats": 1 }
}
```

- Saved after every state-changing action (fight, accept, turn in, rest, loot).
- Loaded at startup; a `[Reset]` button (with confirm) clears the key.
- Max HP and damage are derived from level (not saved).

## 7. UI specification

Single-page app, no frameworks. Text and buttons only; no animations.

### 7.1 Layout

```
+---------------------------------------------------------------------+
| IDLE WOW — Northshire Abbey                  Lv 1   HP 100/100      |
| XP 0/200   Money 0c                          [Quest Log] [Inventory]|
+---------------------------------------------------------------------+
| The abbey of Northshire stands quiet above the valley…              |
|                                                                     |
| People                                              Creatures        |
| ┌───────────────────────────────┐  ┌──────────────────────────────┐ |
| │ Marshal McBride      [Talk]   │  │ Kobold Vermin Lv 1-2  HP 55  │ |
| │ Deputy Willem        [Talk]   │  │                     [Fight]   │ |
| │ Eagan Peltskinner    [Talk]   │  │ Kobold Worker Lv 3 HP 70     │ |
| │ Brother Paxton       [Talk]   │  │                     [Fight]   │ |
| │ …                             │  │ Timber Wolf  Lv 2        [Fight]│
| │ Janos Hammerknuckle  [Talk]   │  │ …                            │ |
| └───────────────────────────────┘  └──────────────────────────────┘ |
|                                                                     |
| Exits: [Northshire Valley (locked)] [Goldshire (locked)]   [Rest]   |
+---------------------------------------------------------------------+
| Log                                                                 |
| > You attack Kobold Vermin for 10. It attacks you for 5.            |
| > You slain Kobold Vermin! +30 XP. Loot: Melted Candle.             |
+---------------------------------------------------------------------+
```

On narrow screens the People/Creatures columns stack vertically.

### 7.2 NPC dialog view (replaces location view)

```
+---------------------------------------------------------------------+
| Marshal McBride                                   [Back to location]|
| "The kobolds grow bolder by the day. Will you help?"                |
|                                                                     |
| Quests:                                                             |
| • Kobold Camp Cleanup (Lv 2)                                        |
|   Kill 10 Kobold Vermin (0/10)                       [Accept]       |
| • Investigate Echo Ridge (Lv 3)                                     |
|   Kill 10 Kobold Workers                          [Accept]          |
| • Report to Goldshire (Lv 5) — requires level 5         (grayed)    |
+---------------------------------------------------------------------+
```

Active quests show progress lines instead of `[Accept]`; ready quests show
`[Turn In]`. Turn-in with `itemChoices` shows the choice buttons:

```
| • Kobold Camp Cleanup — COMPLETE!                   [Turn In]       |
|   After turning in: "Choose a reward:" [Small Boot] [Cloth] …      |
```

### 7.3 Quest log view

Lists active and ready quests with full objective progress and summaries;
completed quests are listed separately (collapsed). `[Back]`.

### 7.4 Inventory view

Grid/list of items with quantities; quest items marked `[Quest]`. `[Back]`.

### 7.5 Interaction details

- All interactions are `<button>` elements (keyboard accessible by default).
- The log area is the last element in the DOM order and auto-scrolls to the
  bottom on append; capped at the last 100 entries.
- Disabled buttons (`locked` exits, level-req quests) use `disabled` attribute
  with reduced-contrast styling.
- No modals: views are swapped in place (location / npc / questlog / inventory).

## 8. Technical implementation

### 8.1 Stack

- **HTML + CSS + vanilla JavaScript (ES2020+).** No frameworks, no build step,
  no external dependencies (fonts/system stack only).
- Data loaded at runtime with `fetch('data/northshire-abbey.json')`.

### 8.2 File layout

```
idle-wow/
  index.html              # entry point (single page, view containers)
  css/
    style.css             # layout, text-based styling, responsive stacking
  js/
    data.js               # loads data/northshire-abbey.json, exposes GAME_DATA
    state.js              # player state, save/load (localStorage), derived stats
    mechanics.js          # combat, XP/leveling, loot rolls, quest progress
    ui.js                 # rendering + event wiring for all views
  data/
    northshire-abbey.json # extracted static data (see §6)
  docs/
    idea.md
    spec.md               # this document
```

### 8.3 Persistence

- `localStorage` key `idlewow.save.v1` (§6.5).
- Save on every mutation; load on startup with schema-version check (ignore
  saves from other versions).
- If `fetch` of the data file fails (e.g. opened via `file://`), show a
  message: "Serve this directory over HTTP (e.g. `python3 -m http.server`)."

### 8.4 Hosting

- GitHub Pages from the `main` branch of `atennapel/llm-playground`.
- Site URL: `https://atennapel.github.io/llm-playground/idle-wow/`.
- No server-side component; everything is static.

### 8.5 Code structure notes

- `mechanics.js` is pure logic (no DOM): `fight(mob, playerState) → result`,
  `grantXp`, `rollLoot`, `applyQuestProgress`. Unit-testable in isolation.
- All tunable constants (damage formulas, XP curve, loot chances) live in one
  `CONFIG` object at the top of `mechanics.js`.
- Rendering is a simple render-per-view function re-drawn from state (no
  virtual DOM needed at this scale).

## 9. Appendix: Northshire Abbey dataset (extracted from Wowhead Forever)

Extracted 2026-02-05 from `wowhead.com/forever` (Elwynn Forest, zone 12).

### 9.1 Friendly NPCs

Quest givers (cluster coords ≈ x 47–52, y 39–43):

| Wowhead id | Name | Coords | Quests (id) |
|---|---|---|---|
| 197 | Marshal McBride | 48.8, 41.6 | Kobold Camp Cleanup (7), Investigate Echo Ridge (15), Skirmish at Echo Ridge (21), Report to Goldshire (54), Follow That Kobold! (91758), The Adventurer (96627), class letters (3100–3105, 92479) |
| 823 | Deputy Willem | 48.2, 42.8 | Bounty on Garrick Padfoot (6), Brotherhood of Thieves (18), A Threat Within (783), Milly Osworth (3903), Eagan Peltskinner (5261) |
| 196 | Eagan Peltskinner | 48.8, 40.2 | Wolves Across the Border (33) |
| 951 | Brother Paxton | 49.4, 40.4 | Rascally Rodents (91743), Mining Consultant (91745), Book Inventory (92124), Ink Supplies (345), Return to Kristoff (346) |
| 375 | Priestess Anetta | 49.8, 39.6 | In Favor of the Light (5623) *(also trainer)* |
| 459 | Drusilla La Salle | 49.8, 42.6 | The Stolen Tome (1598) *(also trainer)* |
| 9296 | Milly Osworth | 50.6, 39.4 | Milly's Harvest (3904), Grape Manifest (3905) |
| 248415 | Tordrin Sternblade | 51.2, 40.8 | Shhh! We're Hunting Kobolds (91772) *(Forever addition; also trainer)* |

Trainers: 198 Khelden Bremen (49.6, 39.4), 911 Llane Beshere (50.2, 42.2),
915 Jorik Kerridan (50.4, 40.0), 925 Brother Sammuel (50.2, 42.0), 247227
Riley Peltskinner (47.0, 39.8), 247223 Nancy Songflower (52.4, 43.8).

Vendors / repairers: 78 Janos Hammerknuckle (47.2, 41.8, weaponsmith +
repair), 152 Brother Danil (47.4, 41.6, general supplies), 190 Dermot Johns
(47.6, 41.4, cloth & leather + repair), 1213 Godric Rothgar (47.6, 41.4,
repair), 6373 Dane Winslow (50.0, 42.6), 247227 Riley Peltskinner (47.0, 39.8).

Spirit Healer: 6491 (49.4, 43.4).

### 9.2 Mobs (Elwynn Forest, Northshire-relevant)

| Wowhead id | Name | Levels | React | Notes |
|---|---|---|---|---|
| 6 | Kobold Vermin | 1–2 | hostile | Health 55 (from Wowhead); target of Kobold Camp Cleanup |
| 257 | Kobold Worker | 3 | hostile | Target of Investigate Echo Ridge |
| 80 | Kobold Laborer | 3–4 | hostile | Target of Skirmish at Echo Ridge; drops Stolen Books |
| 69 | Timber Wolf | 2 | neutral | Drops Tough Wolf Meat |
| 40 | Kobold Miner | 6–7 | hostile | Flavor / higher-level fight |
| 30 | Forest Spider | 5–6 | hostile | Flavor |
| 38 | Defias Thug | 3–4 | hostile | Flavor; drops Red Burlap Bandanas (future quest 18) |
| 103 | Garrick Padfoot | 5 | hostile | Quest-target elite (Bounty on Garrick Padfoot) |

### 9.3 Implemented quest chain

| Id | Quest | Lv (req) | Giver → Turn-in | Objectives | Rewards |
|---|---|---|---|---|---|
| 783 | A Threat Within | 1 (1) | Willem → McBride | Talk to Marshal McBride | 40 XP |
| 7 | Kobold Camp Cleanup | 2 (1) | McBride → McBride | Kill 10 Kobold Vermin | 170 XP, 25c |
| 33 | Wolves Across the Border | 2 (1) | Peltskinner → Peltskinner | Collect 8 Tough Wolf Meat | 170 XP, choice: item 80 / 6070 |
| 91743 | Rascally Rodents | 2 (1) | Paxton → Paxton | Collect 8 Stolen Books (from kobolds) | 170 XP, 17c, choice: 247846 / 247841 / 247840 |
| 15 | Investigate Echo Ridge | 3 (1) | McBride → McBride | Kill 10 Kobold Workers | 250 XP |
| 91758 | Follow That Kobold! | 4 (1) | McBride → Sternblade | Talk to Tordrin Sternblade | 35 XP |
| 21 | Skirmish at Echo Ridge | 5 (1) | McBride → McBride | Kill 12 Kobold Laborers | 450 XP, choice: 2186 / 2691 / 11192 |
| 6 | Bounty on Garrick Padfoot | 5 (2) | Willem → Willem | Kill Garrick Padfoot (bring his head) | 335 XP, choice: 6076 / 60 / 3070 |

Data-only (not offered in prototype): 54 Report to Goldshire (requires
Goldshire), 18 Brotherhood of Thieves (Defias camp out of area), 1598 The
Stolen Tome, 3904/3905 Milly's quests, 5623 In Favor of the Light, 91772 Shhh!
We're Hunting Kobolds (requires Goldshire), 96627 The Adventurer, class
letters, 345/346 (lv 20+), 91745/92124 (gather-type).

### 9.4 Open data TODOs (for extraction milestone)

- Resolve Wowhead item ids/names for reward choices: 80, 6070, 2186, 2691,
  11192, 6076, 60, 3070, 247846, 247841, 247840 (via `Gatherer.addData(3)`
  blocks or item pages).
- Resolve quest-item keys → Wowhead ids: Tough Wolf Meat, Stolen Book,
  Garrick's Head.
- Collect health values for the remaining prototype mobs (Kobold Worker,
  Kobold Laborer, Timber Wolf, Garrick Padfoot, …) from their creature pages
  (`Health: <n>` line); formula fallback `25 + 15×maxLevel` until then.
- Confirm money units (assumed copper) and pull item names for junk loot
  (e.g. Melted Candle 755, Refreshing Spring Water 159).

## 10. Milestones

1. **Data extraction** — produce `data/northshire-abbey.json` from the tables
   in §9, resolving the TODOs in §9.4. *(Research done; extraction pending.)*
2. **App shell** — `index.html`, CSS, view switching; render location view from
   data (static lists, no interactions yet).
3. **NPC dialog + quests** — talk view, accept/turn-in, quest log with live
   objective progress.
4. **Combat** — fight resolution, XP/leveling, loot, money, rest; log output.
5. **Persistence** — localStorage save/load/reset.
6. **Deploy** — GitHub Pages from `main`; verify at
   `https://atennapel.github.io/llm-playground/idle-wow/`.
7. *(Stretch)* Repeat-fight toggle (idle flavor), vendor shops, first exit
   (Northshire Valley) as a second location.

## 11. Test checklist (prototype acceptance)

- [ ] Location shows all NPCs and mobs from the data file.
- [ ] Can accept A Threat Within → talk to McBride → quest becomes ready →
      turn in → 40 XP granted, level bar updates.
- [ ] Fighting Kobold Vermin deals/takes damage per formulas, logs rounds,
      grants XP + loot; kill progress increments quest 7.
- [ ] Collecting 8 Tough Wolf Meat from Timber Wolves completes quest 33.
- [ ] Reward choice presented on turn-in; chosen item enters inventory.
- [ ] Defeat sets HP to 25%; Rest restores to max.
- [ ] Level up at 200 XP: full heal, stats increase, log message.
- [ ] Reload page: level, XP, HP, money, inventory, quest states restored.
- [ ] Reset clears the save.
- [ ] Locked exits are disabled.
- [ ] Works on mobile-width viewport (columns stack).
- [ ] No animations; text/buttons only.