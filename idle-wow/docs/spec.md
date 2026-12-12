# Idle WoW — Prototype Specification

**Status:** Draft v2 (classes, skills, character creation, tick combat)
**Date:** 2026-12-12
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

1. Create a character on first start: name, gender, and class (Warrior).
2. Browse the NPCs and mobs at the location.
3. Talk to NPCs, accept and turn in quests; buy class skills from trainers.
4. Fight mobs in interactive tick-based combat — spend Rage on skills between
   blows — to gain XP, levels, money, and items.
5. Track quest objectives (kills / collections / talks) and complete the
   Northshire quest chain.
6. Progress persists in `localStorage`.

The game is text- and button-based. Combat is a live overlay session with
animated HP/rage bars and a hit feed (respects `prefers-reduced-motion` for
CSS animations; ticks still run).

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
- Vendors/shops, repair, spirit healing services (NPCs exist in data and are
  talkable, but their services are not implemented). Class trainers are
  implemented for the player's own class only (§5.10).
- Sound and raster art (one hand-crafted SVG location picture; class/skill
  icons are emoji).
- Accounts, servers, multiplayer, analytics.
- More than one class, talent trees, equipment, higher skill ranks.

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
- **trainers** (Khelden Bremen — warrior trainer, implemented; Llane Beshere,
  Jorik Kerridan, Brother Sammuel, Riley Peltskinner, Nancy Songflower) and
  **vendors/repairers** (Janos Hammerknuckle, Brother Danil, Dermot Johns,
  Godric Rothgar, Dane Winslow) — talkable; other services not implemented,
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

### 5.4 Combat (tick-based session)

Clicking `[Fight]` on a mob opens an **interactive combat overlay**. Combat
advances one tick at a time (default 700 ms, `combatTickMs`) so the player can
spend Rage on skills between blows:

1. Each tick: the player auto-attacks (`dmg = (6 + 2×playerLevel) + rand(0..4)`,
   + Rage buff if active), gains `ragePerHit` (10) Rage, then the mob acts
   (`dmg = mobDamage + rand(0..2)`, subject to stun/miss/slow debuffs).
2. End-of-tick effects: Rend bleeds the mob, buff/debuff durations tick down.
3. Combat ends when a combatant reaches 0 HP, or after 12 rounds (withdraw).
4. **Victory:** gain XP and loot (see 5.5); mob is "defeated" (mobs are
   infinitely available in the prototype — no respawn timers).
5. **Defeat:** player retreats; HP is set to 25% of max.
6. **Withdraw** (button): keeps whatever HP the session left the player with.

Overlay controls: skill buttons (gated by `canUseSkill` — rage cost, once-per-
fight limits), `[Fast ⏩]` speed toggle (90 ms ticks), `[Withdraw]`, and
`[Continue]` once the session ends. Rage resets to 0 at the start of every
fight and caps at `rageMax` (100). All outcomes are applied to persistent
state (XP, loot, quest progress, HP) exactly once when the session ends.

Initial formulas (tunable constants in one config block):

| Quantity | Formula | Example |
|---|---|---|
| Player max HP | `100 + 10×(level−1)` | Lv1 = 100 |
| Player damage | `(6 + 2×level) + rand(0..4)` | Lv1 = 8–12 |
| Mob health | from data where known (Kobold Vermin = 55); else `25 + 15×maxLevel` | Kobold Worker (lv3) ≈ 70 |
| Mob damage | `2 + maxLevel + rand(0..2)` | Vermin = 4–6 |
| Mob XP | `15 × maxLevel`; ×0.25 (gray) if `playerLevel > maxLevel + 3` | Vermin = 30 |
| Rage per auto-attack | `ragePerHit` = 10, cap 100 | — |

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

### 5.9 Character creation

On first start (fresh save, or a migrated save without a class), a creation
overlay asks for:

- **Name** (free text, required).
- **Gender** (male / female radio, required).
- **Class** (card buttons; Warrior only for now, required).

`[Begin Adventure]` is disabled until all three are filled. On confirm, the
player gets the class's `startingSkills` and the header shows
`<class icon> Name (Class)`. The overlay cannot be dismissed without choosing.

### 5.10 Classes and skills

- **Classes** (data-driven): id, name, icon (emoji), resource, description,
  `startingSkills`. Warrior: resource **Rage**, starts with Heroic Strike.
- **Skills** belong to a class and have: `reqLevel`, `rageCost`,
  `priceCopper` (trainer price), icon, and an effect understood by
  `mechanics.useSkill`. Eight Warrior skills are implemented (values scaled
  from Wowhead Forever rank-1 abilities):

| Skill | Lv | Rage | Price | Effect |
|---|---|---|---|---|
| 💥 Heroic Strike | 1 | 15 | free (starting) | +damage on next hit |
| 📢 Battle Shout | 1 | 10 | 80c | +3 damage per hit, buff |
| 🩸 Rend | 4 | 10 | 25c | bleed 5/tick for 3 ticks |
| 🛡️ Charge | 4 | 0 | 40c | stun mob 1 tick + damage, once per fight |
| ⚡ Thunder Clap | 6 | 20 | 60c | damage + slow mob (−50% dmg, capped) |
| 🦵 Hamstring | 8 | 10 | 60c | damage + slow mob |
| ⛏️ Sunder Armor | 10 | 15 | 100c | +2 persistent damage on mob (stacks 3×) |
| 😱 Demoralizing Shout | 14 | 10 | 150c | −3 mob damage, debuff |

- **Trainers:** an NPC with `trainsClass` matching the player's class shows a
  skill shop in its dialog: icon, name, level requirement, rage cost, price,
  and description per skill. Buttons are disabled (or replaced by "✓ Learned" /
  "Requires level N") based on state. Buying deducts copper and adds the skill
  to the player.

## 6. Data model

All static data lives in `data/northshire-abbey.json` (one file per location;
future locations add files). Loaded once at startup via `fetch`.

```jsonc
{
  "version": 3,
  "source": "https://www.wowhead.com/forever",
  "location": {
    "id": "northshire-abbey",
    "name": "Northshire Abbey",
    "zone": "Elwynn Forest",
    "wowheadZoneId": 12,
    "description": "The abbey of Northshire stands quiet above the valley, while kobolds raid the fields below.",
    "picture": "assets/northshire-abbey.svg",
    "exits": [
      { "to": "northshire-valley", "name": "Northshire Valley", "unlocked": false },
      { "to": "goldshire", "name": "Goldshire", "unlocked": false }
    ]
  },
  "classes": [ /* see 6.5 */ ],
  "skills": [ /* see 6.5 */ ],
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
  "trainsClass": null,           // e.g. "warrior" => shows skill shop for warriors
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

### 6.5 Class and skill

```jsonc
// classes[]
{
  "id": "warrior",
  "name": "Warrior",
  "icon": "⚔️",
  "resource": "Rage",
  "description": "A master of arms…",
  "startingSkills": ["heroic-strike"]
}

// skills[]  (values scaled from Wowhead Forever rank-1 abilities)
{
  "id": "rend",
  "name": "Rend",
  "icon": "🩸",
  "wowheadId": 772,              // spell id on wowhead.com/forever
  "class": "warrior",
  "reqLevel": 4,
  "rageCost": 10,
  "priceCopper": 25,             // trainer price; 0 = starting skill
  "desc": "Wounds the target…",
  "effect": { "type": "rend", "damage": 5, "ticks": 3 }
}
```

Effect types understood by `mechanics.useSkill`: `heroic-strike`, `buff`
(battle-shout), `rend`, `charge` (stun), `thunderclap` (slow), `hamstring`
(slow), `sunder` (armor reduce), `demoralizing` (mob damage down).

### 6.6 Save game (`localStorage`)

Key: `idlewow.save.v1`. Value (JSON):

```jsonc
{
  "version": 1,
  "savedAt": 1770000000000,
  "player": {
    "name": "Albert",
    "gender": "male",
    "class": "warrior",          // null => creation overlay on next load
    "skills": ["heroic-strike"],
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

- Saved after every state-changing action (fight, accept, turn in, rest, loot,
  skill purchase, creation).
- Loaded at startup; a `[Reset]` button (with confirm) clears the key.
- Older saves missing `name`/`gender`/`class`/`skills` are migrated (fields
  filled in); unclassed saves re-open the creation overlay.
- Max HP and damage are derived from level (not saved).

## 7. UI specification

Single-page app, no frameworks. Text and buttons; emoji icons; one SVG
location picture. Overlays (combat, character creation) are the only modals.

### 7.0 Character creation overlay

Shown on first start (and after Reset). Fields: name input, gender radios,
class cards (icon + name + resource + description). `[Begin Adventure]` stays
disabled until valid; invalid submits show an inline error. The overlay covers
the whole screen and blocks the game behind it.

### 7.1 Layout

```
+---------------------------------------------------------------------+
| IDLE WOW — Northshire Abbey   ⚔️ Albert (Warrior)  Lv 1  HP 100/100|
| XP 0/200   Money 0c                          [Quest Log] [Inventory]|
+---------------------------------------------------------------------+
| [picture: assets/northshire-abbey.svg — abbey at dusk]              |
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

The most recent log line is also pinned in a banner at the top of the screen
(color-matched). On narrow screens the People/Creatures columns stack
vertically.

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

If the NPC trains the player's class (`trainsClass`), a **skill shop** is
shown below the quests:

```
| Training (Warrior):                                                 |
| • 💥 Heroic Strike (Lv 1 · 15 rage)          ✓ Learned              |
| • 📢 Battle Shout (Lv 1 · 10 rage) — 80c     [Learn — 80c]          |
| • 🩸 Rend (Lv 4 · 10 rage) — 25c             Requires level 4       |
```

### 7.3 Quest log view

Lists active and ready quests with full objective progress and summaries;
completed quests are listed separately (collapsed). `[Back]`.

### 7.4 Inventory view

Grid/list of items with quantities; quest items marked `[Quest]`. `[Back]`.

### 7.5 Combat overlay

```
+---------------------------------------------------------------------+
| You vs. Kobold Vermin                                               |
| ⚔️ Albert                     Kobold Vermin                         |
| HP [██████████----] 84/100   HP [██████------] 33/55                |
| Rage [████--------] 40/100                                        |
| [💥 Heroic Strike 15] [📢 Battle Shout 10]  … (disabled if !canUse) |
| > You strike Kobold Vermin for 11.                                  |
| > Kobold Vermin strikes you for 4.                                 |
|                       [Fast ⏩] [Withdraw]                          |
+---------------------------------------------------------------------+
```

When the session ends, `[Withdraw]`/`[Fast]`/skill buttons hide and
`[Continue]` appears (focused). HP bars animate (`width` transition);
`prefers-reduced-motion` disables CSS animations only — ticks still run.

### 7.6 Interaction details

- All interactions are `<button>` elements (keyboard accessible by default).
- The log area is the last element in the DOM order and auto-scrolls to the
  bottom on append; capped at the last 100 entries.
- Disabled buttons (`locked` exits, level-req quests, unaffordable skills) use
  the `disabled` attribute with reduced-contrast styling.
- Views are swapped in place (location / npc / questlog / inventory); the only
  overlays are combat and character creation.

## 8. Technical implementation

### 8.1 Stack

- **HTML + CSS + vanilla JavaScript (ES2020+).** No frameworks, no build step,
  no external dependencies (fonts/system stack only).
- Data loaded at runtime with `fetch('data/northshire-abbey.json')`.

### 8.2 File layout

```
idle-wow/
  index.html              # entry point (single page, view containers, overlays)
  CHANGELOG.md            # release history (Keep a Changelog format)
  css/
    style.css             # layout, dark fantasy styling, responsive stacking
  js/
    version.js            # game version (single source of truth; shown in footer)
    data.js               # loads data/northshire-abbey.json; lookups by id/key
    state.js              # player state, save/load (localStorage), migration
    mechanics.js          # tick combat sessions, skills, XP/leveling, loot
    ui.js                 # rendering + event wiring, creation, trainer shop
  assets/
    northshire-abbey.svg  # hand-crafted location picture (abbey at dusk)
  data/
    northshire-abbey.json # extracted static data (see §6)
  docs/
    idea.md
    spec.md               # this document
```

Releases are versioned (semantic): bump `js/version.js` and add a
`CHANGELOG.md` entry. The footer shows `Idle WoW vX.Y.Z` with a link to the
changelog.

### 8.3 Persistence

- `localStorage` key `idlewow.save.v1` (§6.6).
- Save on every mutation; load on startup with schema-version check (ignore
  saves from other versions).
- If `fetch` of the data file fails (e.g. opened via `file://`), show a
  message: "Serve this directory over HTTP (e.g. `python3 -m http.server`)."

### 8.4 Hosting

- GitHub Pages from the `main` branch of `atennapel/llm-playground`.
- Site URL: `https://atennapel.github.io/llm-playground/idle-wow/`.
- No server-side component; everything is static.

### 8.5 Code structure notes

- `mechanics.js` is pure logic (no DOM, injected RNG):
  `createCombat(mob, player) → session`, `combatTick(session, mob, player, rng)
  → lines`, `useSkill(session, skill, mob, player, rng) → lines | null`,
  `canUseSkill(session, skill)`, plus `maxHp`, `mobHealth`, `mobXp`,
  `applyXp`, `rollLoot`. Unit-testable in isolation; the UI drives the timers.
- All tunable constants (damage formulas, XP curve, loot chances, rage rates,
  tick durations) live in one `CONFIG` object at the top of `mechanics.js`.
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

- [x] Location shows all NPCs and mobs from the data file + location picture.
- [x] First start shows the creation overlay; name/gender/class required;
      header shows `<icon> Name (Class)` afterwards.
- [x] Can accept A Threat Within → talk to McBride → quest becomes ready →
      turn in → 40 XP granted, level bar updates.
- [x] Fighting Kobold Vermin: tick-based session, rage builds per hit,
      Heroic Strike / Battle Shout usable mid-fight, grants XP + loot; kill
      progress increments quest 7.
- [x] Withdraw keeps session HP; defeat sets HP to 25%; Rest restores to max.
- [x] Khelden Bremen shows the Warrior skill shop; level/affordability gating;
      buying deducts copper and adds the skill.
- [x] Collecting 8 Tough Wolf Meat from Timber Wolves completes quest 33.
- [x] Reward choice presented on turn-in; chosen item enters inventory.
- [x] Level up at 200 XP: full heal, stats increase, log message.
- [x] Reload page: name, class, skills, level, XP, HP, money, inventory, quest
      states restored; unclassed save re-opens creation.
- [x] Reset clears the save and re-opens creation.
- [ ] Locked exits are disabled.
- [ ] Works on mobile-width viewport (columns stack).
- [x] No console errors; `prefers-reduced-motion` disables CSS animations.