# Idle WoW — Prototype Specification

**Status:** Draft v4 (vendors, equipment, durability, real icons, mining)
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

The prototype implements the core loop for three locations — Northshire Abbey
and Goldshire (the Human starting area), plus the Valley of Trials (the Orc
starting zone in Durotar):

1. Create a character on first start: name, gender, race (Human or Orc), and
   class (Warrior or Mage). New characters begin in their race's starting
   zone (`races[].startingLocation`): Human → Northshire Abbey, Orc → Valley
   of Trials.
2. Browse the NPCs and mobs at the location.
3. Talk to NPCs, accept and turn in quests; buy class skills from trainers;
   buy/sell gear at vendors; learn professions (Mining) from trainers.
4. Fight mobs in interactive tick-based combat — spend Rage on skills between
   blows — to gain XP, levels, money, and items.
5. Equip weapons/armor; gear wears down when hit and can be repaired.
6. Mine ore deposits with a Mining Pick; depleted veins respawn and raise
   your mining skill.
7. Track quest objectives (kills / collections / talks) and complete the
   Northshire quest chain (ending with Report to Goldshire).
8. Travel between unlocked locations (Northshire Abbey ↔ Goldshire; the
   Valley of Trials currently has only a locked exit, so it is a dead-end
   start zone).
9. Progress persists in `localStorage`.

The game is text- and button-based. Combat is a live overlay session with
animated HP/rage bars and a hit feed (respects `prefers-reduced-motion` for
CSS animations; ticks still run).

## 2. Goals and non-goals

### Goals (prototype)

- Three playable locations: Northshire Abbey, Goldshire, and the Valley of
  Trials (Orc starting zone), with free travel between the Elwynn pair (§5.8).
- Real data from Wowhead Forever: NPCs (with quests), mobs (levels, health),
  quests (objectives, XP, money, item rewards), items (stats, vendor costs,
  sell prices, slots, durability).
- Core loop: talk → accept quest → fight mobs → complete objectives → turn in.
- Player progression: XP, levels, health, money, inventory, equipment.
- Vendors with buy/sell and repair (§5.11); slot-based equipment with
  durability wear.
- Quest tracking with live objective progress.
- Save/load via `localStorage`.
- Real Wowhead icons (items, skills, classes) and real location pictures,
  downloaded to `assets/` — no hotlinking, no runtime calls to Wowhead.
- Static site: HTML + CSS + vanilla JS, hosted on GitHub Pages from `main`,
  entry point `idle-wow/index.html`.

### Non-goals (prototype) — future work

- **Idle/offline mechanics** (auto-repeat combat, offline progress, mob respawn
  timers). The prototype is click-driven; the data model and architecture leave
  room for these later.
- Further locations/zones beyond the three (the Northshire Valley exit stays
  locked; no data for it yet; the Valley of Trials' Razor Hill exit stays
  locked; the Valley's vendor wares are deferred — its mining node shipped
  in v0.22.0).
- Spirit healing services, auction house, bag slots, item quality tiers, set
  bonuses, enchantments. Item "use" effects exist for profession books
  (§5.12), food, and mana drinks (§5.7). Class trainers are implemented for
  Warrior and Mage only (§5.10).
- Sound; animated art.
- Accounts, servers, multiplayer, analytics.
- Talent trees, higher skill/spell ranks, and classes beyond Warrior and
  Mage (v0.11.0).

## 3. Data source: Wowhead Forever

All game data is sourced from **https://www.wowhead.com/forever** (WoW Forever
private-server database). Northshire Abbey is not a separate zone on Wowhead
Forever — it is part of **Elwynn Forest (zone id 12)**; the abbey's NPCs are
identified by map coordinates (cluster at roughly x 47–52, y 39–43).

The Valley of Trials data instead comes from **foreverwiki.net** (v0.20.0):
Wowhead blocks direct scraping (403), but foreverwiki serves the same Forever
data (creature/NPC/item pages, zone maps at `/maps/<id>.jpg`) and can be
fetched with a browser User-Agent. foreverwiki's own map/zone numbering
(differs from Wowhead's) is noted in `docs/TODO.md`; the valley file carries
`wowheadZoneId: 14` (Durotar), verified separately.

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
| Item combat/vendor data | Item tooltip JSON (`jsonequip`) | `slotbak` (slot ids → mapped to game slots), `sellprice` (copper); vendor buy costs come verbatim from the Forever shop "Cost" column — pack deals ("Xc for N") are stored as `{key, count, price}` shop entries (§5.11) |
| Icons & pictures | `wow.zamimg.com` (not behind the WAF) | `https://wow.zamimg.com/images/wow/icons/large/<iconName>.jpg`; downloaded once to `assets/icons/` (no hotlinking) |

**Extraction is a one-time, offline process.** The game never calls Wowhead at
runtime (WAF + CORS). Extracted data is committed to the repo as static JSON
(icons committed as local jpgs). Beware of WAF rate-limiting: space out
requests and prefer direct page loads.

> Data is © Blizzard Entertainment via Wowhead. Fan project, non-commercial.

## 4. Prototype scope: starting areas (three locations)

### 4.1 Northshire Abbey (`northshire-abbey`)

- **8 quest givers** (Marshal McBride, Deputy Willem, Eagan Peltskinner,
  Brother Paxton, Priestess Anetta, Drusilla La Salle, Milly Osworth, Tordrin
  Sternblade — the last four carry `implemented: false` because every quest
  they offer is a skeleton; §6.1),
- **trainers** (Khelden Bremen — mage trainer, implemented; Llane Beshere —
  warrior trainer, implemented; Jorik Kerridan, Brother Sammuel, Riley Peltskinner,
  Nancy Songflower) and
  **vendors/repairers** (Janos Hammerknuckle, Brother Danil, Dermot Johns,
  Godric Rothgar, Dane Winslow) — talkable; other services not implemented,
- **mobs** of the Northshire valley: kobolds (Vermin, Worker, Laborer, Miner),
  Timber Wolves, Forest Spiders, Defias Thugs, and the quest-target elite
  Garrick Padfoot,
- **10 implemented quests** forming the Northshire chain (see §9.3) — the
  chain ends with Report to Goldshire (54), turned in at Goldshire,
- **exits**: Northshire Valley (locked), Goldshire (unlocked — travel).

### 4.2 Goldshire (`goldshire`)

- **NPCs (8)**: Marshal Dughan (quest giver — turn-in for 54), Lyria Du Lac
  (warrior trainer), Innkeeper Farley and Tharynn Bouden (vendors), Nordun
  Steadysight (ranged-weapon vendor + repairs), Corina Steele, Kurran Steele,
  Andrew Krighton (repairers),
- **mobs (5)**: Kobold Tunneler / Kobold Geomancer, Defias Cutpurse /
  Defias Bandit / Defias Rogue Wizard (Lv 5–10, hostile),
- **items (17)**: shortbows + hornwood recurve bow, blunderbusses, ammo
  (flavor goods), trade supplies (coarse thread, bleach, mild spices, weak
  flux), tools (blacksmith hammer, fishing pole), food/drink, and the
  Pikeman Shield (quest 54 reward),
- **1 mining node**: Copper Vein (same loot table as the Abbey's),
- its quests live in the base data file (the only one, 54, is accepted at the
  Abbey), so the location file carries `quests: []`.

Fiction note: the abbey "location" includes the surrounding valley where the
kobolds and wolves roam, consistent with the quests (given at the abbey,
completed in the valley). Goldshire is the town south of the Abbey; travel
between the two is free (§5.8).

### 4.3 Valley of Trials (`valley-of-trials`) — v0.20.0, quests v0.21.0, mining v0.22.0

The Orc starting zone (Durotar, `wowheadZoneId: 14`; data from foreverwiki —
see §3). The quest chain landed in v0.21.0:

- **7 mobs**: Mottled Boar (Lv 1–2), Scorpid Worker (Lv 3), Vile Familiar
  (Lv 3–4), Sarkoth (Lv 4, unique — drops Mangled Claw), Lazy Peon (Lv 4),
  plus critters Adder and Hare; reactions from foreverwiki's "Friendly to"
  field (Mottled Boar / Scorpid Worker / Adder / Hare / Lazy Peon neutral,
  Vile Familiar / Sarkoth hostile),
- **26 NPCs**: 10 quest givers — 5 wired with quests and flipped
  `implemented: true` (Gornek offers 16, Hana'zua 2, Zureetha Fargaze 3,
  Kaltunk 1, Ruzan 2), 3 carry deferred skeleton ids but stay inert (Galgar,
  Canaga, Thazz'ril); the 7 class trainers (Frang, Jen'shan, Rwag, Nartok,
  Shikrik, Ken'jai, Mai'ah) are turn-in-only for the tablet/parchment
  quests, plus mining trainer Norzsh (v0.22.0: also sells Mining Pick,
  Blacksmith Hammer, and Apprentice's Mining Pack — foreverwiki single
  prices), repairers/vendors Kzan Thornslash (v0.23.0: 8 weapons at
  foreverwiki prices, a few copper below the Abbey's global costs), Huklah
  and Rarc (v0.27.0: 12 cloth/leather + 8 mail/shield pieces at
  foreverwiki Store-table prices), and flavor vendors
  Duokna (v0.23.0: arrow/shot 200-packs, bread/water 5-packs, throwing
  tools, tool bags) and Zlagk (v0.23.0: 12 food/drink packs of 5) plus
  inert NPCs,
- **50 items**: the 11 v0.20.0 quest/vendor goods (Sarkoth's Mangled Claw
  is a quest-type drop, maxcount 1) + 10 v0.21.0 quest reward items (armor
  and weapon choices such as Soft Wool Boots and Primitive Club,
  foreverwiki-verified stats/icons) + 9 v0.23.0 Zlagk food/drink wares
  (Melon Juice through Roasted Quail — foreverwiki-verified use effects,
  level requirements, sell prices, and icons) + 20 v0.27.0 armor wares
  (Huklah's 12 cloth/leather pieces and Rarc's 6 mail pieces + 2 shields,
  foreverwiki-verified armor/durability/sell prices/icons),
- **31 quests** (21 implemented + 10 skeletons for deferred quests): the
  Valley opening chain — Cutting Teeth → Sting of the Scorpid, Sarkoth
  (parts 1–2), Vile Familiars (792 + Ruzan's parts 1–2), Your Place In The
  World, and 12 tablet/parchment delivery quests from Gornek to the class
  trainers (approximated as talk objectives — see TODO.md),
- **1 mining node** (v0.22.0): Copper Vein (foreverwiki object 1731, no
  skill minimum, key `valley-copper-vein`) with foreverwiki's loot table —
  Copper Ore always, Rough Stone 44% (1–2), Malachite/Tigerseye/Shadowgem
  1% each (foreverwiki labels these "Classic data"; Pyrite/Blood Shard
  rates are unmeasured and skipped — see TODO.md),
- **exits**: Razor Hill (locked) — the
  Valley is currently a dead-end start zone; no exit links it to Elwynn,
- picture: crop of foreverwiki's Durotar zone map.

## 5. Game mechanics

### 5.1 Location view

The main screen shows:

- Player status frame (v0.12.0, tweaked v0.12.1): the level inside a circle,
  then WoW-style unit frame bars — XP (purple, `x/y XP`) on top, HP (red,
  `x/y HP`, with a `(+N/s)` suffix while a food buff is active) below; mages
  also get a mana bar (blue, `x/y Mana`, hidden for warriors). Bar labels
  come after the numbers. The header top row carries the title, player line,
  location, money, and the Quest Log / Inventory / Characters buttons
  (Reset was replaced by the Characters roster in v0.14.0).
- Location name + flavor description.
- **People** list: every friendly NPC with a `[Talk]` button. Quest-state
  icons (v0.13.0) render in front of names — small inline SVG markers, first
  match wins: yellow `?` (a ready quest turns in at this NPC), yellow `!` (a
  quest can be accepted here), gray `?` (an active quest is tied to this NPC),
  gray `!` (a quest here is level-locked for the player). Each icon has a
  tooltip and an aria-label; quests blocked only by a prerequisite quest get
  no icon.
- **Creatures** list: sorted by level, with level range, health, the live
  population left (`n/N here`, v0.19.0 — or a respawn countdown once
  depleted), and a `[Fight]` button; names are colored by difficulty vs. the
  player (green = mob ≤ player level, yellow = 1–2 levels above, red = 3+).
- **Resources** list: mining and gathering nodes with charges left (or a
  live respawn countdown). Mining nodes show the mining skill requirement
  and a `[Mine]` button, disabled with a tooltip reason until Mining is
  learned, a Mining Pick is carried, and the skill requirement is met
  (§5.12). Gathering nodes (`gather: true`, v0.29.0) show a `[Gather]`
  button with no requirement; a unique object (`respawnSec: 0`) shows a
  disabled `[Gone]` button once depleted (§5.13).
- **Exits**: buttons; locked ones are disabled with a "(locked)" hint.
- Action bar: `[Quest Log]`, `[Inventory]`.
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
- `collect` items only drop while the quest is active, and only up to the
  remaining need (`collectNeedFor` in `ui.js`) — excess drops don't land in
  the pack, so the pack count always matches the quest text.
- Turning in grants XP, money, faction **reputation** (the quest's
  `reputation` map, e.g. `{ stormwind: 100 }`; tracked per character in
  `player.reputation` and listed in the quest log), and (if present) a
  **reward choice**: the player picks one item from the choice list via
  buttons. Turn-in consumes exactly the required count of each collect
  objective.
- Only one instance of each quest exists (no repeats).
- Quests with objectives that require leaving the prototype area (e.g. "Report
  to Goldshire") are included in data but flagged `implemented: false` and not
  offered.

### 5.4 Combat (tick-based session)

Clicking `[Fight]` on a mob opens an **interactive combat overlay**. Combat
advances one tick at a time (default 700 ms, `combatTickMs`) so the player can
spend their class resource (Rage / Mana) on skills between blows:

1. Each tick: the player auto-attacks (`dmg = (6 + 2×playerLevel) + rand(0..4)`,
   + Rage buff if active; mages deal the same base damage and may fight with
   the shared `weapon` slot or unarmed), warriors gain `ragePerHit` (10) Rage,
   then end-of-tick effects run (Rend bleed, Fireball burn, Arcane Missiles
   channel), and finally the mob acts (`dmg = mobDamage + rand(0..2)`, subject
   to stun/miss/slow debuffs — **rooted mobs skip their attack**).
2. End-of-tick effects: Rend bleeds the mob, buff/debuff durations tick down.
3. Combat ends when a combatant reaches 0 HP, or after 12 rounds (withdraw).
4. **Victory:** gain XP and loot (see 5.5); the kill spends one spawn of
   that mob type (see "Mob populations" below, v0.19.0).
5. **Defeat:** player retreats; HP is set to 25% of max.
6. **Withdraw** (button): keeps whatever HP the session left the player with.

Overlay controls: skill buttons (gated by `canUseSkill` — resource cost,
once-per-fight limits), `[Fast ⏩]` speed toggle (90 ms ticks), `[Withdraw]`,
and `[Continue]` once the session ends. Rage resets to 0 at the start of
every fight and caps at `rageMax` (100); mages start every fight at **full
mana** and mana does not regenerate in combat (cap `manaMax`, §5.10). The
resource row is class-driven: red Rage bar or blue Mana bar with a label.
All outcomes are applied to persistent state (XP, loot, quest progress, HP)
exactly once when the session ends.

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

**Mob populations (v0.19.0).** Every mob type has a live population
(`spawnCount` in the data — the spawn-point counts forevermastery publishes
for the NPC; the Valley of Trials counts instead come from foreverwiki's
in-box "N/N here" figures — see TODO.md). The location list shows `n/N here`; `[Fight]` is disabled and
the log explains once the type is depleted. A victory decrements the
population (`Mechanics.killMob`, state in `state.mobs` keyed by wowheadId,
per character like node states); emptying a type starts a
`CONFIG.mobRespawnSec` (120s — invented, matching the node respawn; Forever's
spawn timers are undocumented) timer after which the **full** population
returns in one step (group model — individual per-spawn timers are not
simulated). The display helper `Mechanics.mobPopulation` is pure: a passed
timer reads as fully respawned without mutating, and `killMob` normalizes
stale state on the next kill. Quest kill objectives are therefore briefly
blocked while a type respawns (notably Garrick Padfoot, a single spawn).

### 5.5 Loot, money, and inventory

- Each mob has a loot table: `{ item, chance, min, max }` entries plus a money
  drop range (copper). Drop rates and money brackets are curated subsets of
  the foreverwiki Classic drop tables (measured rates where published; drops
  absent from the item DB are omitted rather than invented — see TODO.md §
  Goldshire). Mob XP has no published source; the `15 × maxLevel` convention
  stands.
- Quest-item drops are tuned so the expected kills per objective are reasonable
  (~1.5–2× the required count; e.g. 40–60% chance per kill for quest mobs).
- Loot goes directly to the inventory; `collect` objectives progress
  automatically. New items get a fresh durability entry (§5.11). Quest items
  (type `quest`) are capped to what active quests still need before being
  granted — see §5.3.
- Inventory view lists items with quantities, icons, and stats (edibles also
  show their `use` effect); equip/use/sell actions; quest items are marked.
- Money is accumulated; shown in copper/silver/gold (100c = 1s, 100s = 1g).

### 5.6 Leveling

- XP threshold to go from level L to L+1: `200 × L` (Lv1→2: 200, Lv2→3: 400,
  …). Tunable.
- On level up: full HP restore, max HP +10, damage +2 (per §5.4 formulas);
  mages also refill mana to full (v0.11.0).
- Level-up is logged.

### 5.7 Recovery: passive regen and food

The prototype has no death penalty beyond the 25% HP retreat rule, and no
`[Rest]` button (removed in v0.10.0): recovery is passive and item-driven.

- **Passive regen**: out of combat only, the player regenerates
  `max(1, 1% of max HP)` per second, in every location. Mages additionally
  regenerate mana `max(1, 1% of max mana)` per second (v0.11.0). Regen never
  runs during combat (the one-second idle tick guards on the combat session).
- **Food**: edibles have a `use: { hp, sec }` effect — a heal-over-time buff
  (`Mechanics.useFood`). Eating requires the item's `reqLevel` (v0.23.0).
  Using food at full HP is refused ("you are already at
  full health"); using food while feeding replaces the active buff. The buff
  ticks at `hp / sec` whole HP via a fractional accumulator, stacks with
  passive regen, and is capped at max HP. Its expiry is an absolute timestamp
  (`until`), so it survives reloads: an expired buff pays out its remainder on
  the next tick and logs "You finish your meal." While feeding, the HP bar
  shows `x/y HP (+N/s)`.
- **Drinks (v0.11.0)**: `{ mana, sec }` effects work exactly like food — a
  mana-over-time buff (`Mechanics.useDrink`), but **mages only** (other
  classes are refused: "only mages can drink for mana") and subject to the
  item's `reqLevel` (v0.23.0). Refused at full
  mana; a second drink replaces the first; ticks whole mana via a fractional
  accumulator, caps at max, and survives reloads via the same absolute-`until`
  scheme as `player.feed` (stored as `player.drink`). While drinking, the
  mana bar shows `x/y Mana (+N/s)`.

### 5.8 Exits and travel

Exits are data-driven: each location lists `{ to, name, unlocked }` exits.
Unlocked exits render as Travel buttons; locked ones stay disabled with a
"(locked)" hint. Traveling is free and unlimited (design decision — the real
game gates travel via flight paths etc.), instant, and blocked during combat
(the overlay blocks input anyway; `travelTo` also guards defensively).

The prototype ships three locations:

- **northshire-abbey** → Goldshire (unlocked), Northshire Valley (locked).
- **goldshire** → Northshire Abbey (unlocked), Northshire Valley (locked).
- **valley-of-trials** → Razor Hill (locked) — no exit links it to Elwynn
  yet, so it is a dead-end start zone (v0.20.0).

The player's current location is persisted (`player.location`); old saves
without the field are migrated back to the abbey (no SAVE_VERSION bump —
see §6.7). New characters start in their race's starting zone
(`races[].startingLocation`, §6.5) — set at creation, not via travel. Future
locations add a data file and flip the relevant exit flags.

### 5.9 Character creation and the roster

On first start (fresh install, or an install with no completed characters), a
creation overlay asks for:

- **Name** (free text, required).
- **Gender** (male / female radio, required).
- **Race** (card buttons; Human and Orc, required). Data-driven from the
  `races` array; each race carries a `startingLocation` (§6.5) — the new
  character begins the adventure there (Human → Northshire Abbey, Orc →
  Valley of Trials). No racial traits yet (sets up future `reqrace`); no
  class gating per race yet (Warrior and Mage are both open to both races).
- **Class** (card buttons; Warrior and Mage, required).

`[Begin Adventure]` is disabled until all four are filled. On confirm, the
character is added to the roster and becomes active, placed in the race's
starting zone (welcome + `You begin your journey in <location>, <zone>.` log
lines); the header shows `<class icon> Name (Race Class)`. The overlay cannot
be dismissed without choosing. Existing saves without a `race` are migrated
to `'human'`.

The active character lives under `idlewow.save.v1`; **completed** characters
are mirrored to a roster under `idlewow.chars.v1` (the active one is kept out
of the roster and saved live instead). With more than one roster entry, a
**Characters** overlay replaces the old Reset button: it lists every saved
character (`Name — Level Race Class`, last saved time) with **Play** and
**Delete** (Delete asks for confirmation and removes that character only), and
a **New Character** button that switches to a fresh creation overlay while
keeping the current one on the roster. Switching saves the active character
first and aborts cleanly (e.g. while in combat) without losing anything.

### 5.10 Classes and skills

- **Classes** (data-driven): id, name, icon (local Wowhead class-icon image),
  resource, description, `startingSkills`. Warrior: resource **Rage**, starts
  with Heroic Strike. Mage (v0.11.0): resource **Mana**, starts with Fireball
  and Frost Armor.
- **Skills** belong to a class and have: `reqLevel`, `rageCost` (warriors) or
  `manaCost` (mages), `priceCopper` (trainer price), icon (local Wowhead
  spell-icon image), and an effect understood by `mechanics.useSkill`. Eight
  Warrior skills are implemented (values scaled from Wowhead Forever rank-1
  abilities):

| Skill | Lv | Rage | Price | Effect |
|---|---|---|---|---|
| Heroic Strike | 1 | 15 | free (starting) | +damage on next hit |
| Battle Shout | 1 | 10 | 10c | +3 damage per hit, buff |
| Rend | 4 | 10 | 1s | bleed 5/tick for 3 ticks |
| Charge | 4 | 0 | 1s | stun mob 1 tick + damage, once per fight |
| Thunder Clap | 6 | 20 | 1s | damage + slow mob (−50% dmg, capped) |
| Hamstring | 8 | 10 | 2s | damage + slow mob |
| Sunder Armor | 10 | 15 | 100c | +2 persistent damage on mob (stacks 3×) |
| Demoralizing Shout | 14 | 10 | 15s | −3 mob damage, debuff |

Tuition prices are the real WoW: Forever trainer costs (verified in v0.14.1),
except Sunder Armor: the Forever trainer sells no Sunder Armor rank 1 (its
first rank is rank 2 at Lv 22), so the prototype keeps its invented 100c.

- **Mana (mages, v0.11.0)**: pool = `100 + 10×(level−1)`
  (`Mechanics.maxMana`), shown as a blue bar under the HP bar (hidden for
  non-mages). Fights start at full mana; mana does **not** regenerate in
  combat; out of combat it regens `max(1, 1% of max mana)`/s alongside HP
  (§5.7); level-ups refill it (§5.6). Spell costs live in `manaCost`
  (`useSkill` deducts them; skill buttons disable when short).

- **Mage spells** (damage ranges captured from the Wowhead Forever
  spellbook pages — fixed rolls, no weapon scaling). Rank 2 entries
  (v0.18.0) come from the same pages; learning one retires its rank 1 via
  the skill's `replaces` field:

| Spell | Lv | Mana | Price | Effect |
|---|---|---|---|---|
| Fireball | 1 | 30 | free (starting) | 15–23 fire + burn 2/round ×5 |
| Fireball R2 | 6 | 45 | 1s | 27–39 fire + burn 3/round ×6 |
| Frost Armor | 1 | 60 | free (starting) | +30 armor for the battle |
| Frost Armor R2 | 10 | 110 | 4s | +110 armor; attackers may be slowed 30% ×5 |
| Frostbolt | 4 | 25 | 1s | 18–21 frost + slow 40% ×5 rounds |
| Frostbolt R2 | 8 | 35 | 2s | 28–32 frost + slow 40% ×6 rounds |
| Fire Blast | 6 | 40 | 1s | 27–35 fire, instant |
| Fire Blast R2 | 14 | 75 | 9s | 57–69 fire, instant |
| Arcane Missiles | 8 | 85 | 2s | channel 22–28 arcane ×3 rounds |
| Arcane Missiles R2 | 16 | 140 | 15s | channel 35 arcane ×4 rounds |
| Frost Nova | 10 | 55 | 4s | 21–24 frost + root ×5 rounds |
| Frost Nova R2 | 26 | 85 | 50s | 35–38 frost + root ×8 rounds |

  All six rank-2 values (levels, mana, damage) were captured from the Wowhead
  Forever spellbook change cards ("Forever · Rank 2" panels).

  Session mechanics: `burnTicks` (Fireball DoT), `channelTicks`
  (Arcane Missiles per-round damage), `rootTicks` (rooted mobs skip their
  attack), `armorBonus` (Frost Armor stacks additively with equipped armor
  inside the existing 30% mitigation cap), `frostSlowChance`/`frostSlowPct`
  (Frost Armor R2 chilling proc — rolled when the mob lands a hit; reuses
  the `slowPct` debuff, capped by `maxSlowReduction`). Rank-2 levels, mana
  costs, and tuition prices were verified against the outof.games
  "Mage Spells by Level in WoW Forever" guide (v0.18.0).

- **Trainers:** an NPC with `trainsClass` matching the player's class shows a
  skill shop in its dialog: icon, name, level requirement, resource cost
  (rage or mana), price, and description per skill. Buttons are disabled (or
  replaced by "✓ Learned" / "Requires level N") based on state. Buying
  deducts copper and adds the skill to the player. Warrior: Llane Beshere
  (abbey) and Lyria Du Lac (Goldshire); Mage: Khelden Bremen (abbey).

### 5.11 Vendors, equipment, and durability

- **Vendors:** NPCs with a `shop` array open a shop view from their dialog
  ("Browse wares"). Shop entries are either plain item keys (one unit at the
  global `cost`), `{key, price}` (vendor-specific price — e.g. Kzan sells
  the Shortsword for 54c where the Abbey's global cost is 56c), or
  `{key, count, price}` (**pack deals**, foreverwiki's "Xc for N" — the
  price buys `count` units at once, e.g. Duokna's Rough Arrow "10c for 200").
  Packs are **all-or-nothing**: refused unless the full price is affordable
  and the remaining stack room is ≥ `count` (no partial fills). Sell prices
  come from real item `sellprice` data. Northshire has four shopkeepers
  (e.g. Janos Hammerknuckle — weapons and repairs; Brother Danil —
  supplies). NPCs flagged `repairs: true` also offer "Repair all".
- **Buying:** copper is deducted; items go to the inventory and get a fresh
  durability entry. Stack limits: `maxcount` (default 99; foreverwiki gives
  arrows/shots 200 and food/drink 20); the buy button disables at the cap
  ("Pack full"), when the remaining room is below a pack's `count` ("Not
  enough pack room"), and when unaffordable.
- **Selling:** any pack item with a `sellprice` (quest items never have one)
  can be sold from the shop's Sell list or directly from the inventory.
  Equipped items are *not* in the pack, so they cannot be sold until unequipped
  (unique-ownership model — mobs drop no equipment, so each piece is unique).
- **Equipment:** slot-based (`weapon`, `shield`, `chest`, `legs`, …from the
  real `slotbak` mapping). Equipping a filled slot swaps the old item back into
  the pack. Items have a `reqLevel` (default 1); the Equip button disables
  below it. Gear affects combat:
  - weapon `dps` adds flat damage to every player hit (rounded);
  - `armor` points mitigate mob damage at 0.4%/point, capped at 30%.
- **Durability:** every equippable item has `dura` (max points). When the
  player takes a mob hit, each equipped item with durability above 0 has a 10%
  chance to lose 1 point. Items at 0 durability give **no** combat bonuses
  until repaired. Wear/breakage is logged when an item crosses the 1/3
  threshold or breaks.
- **Repair:** `repairCostPerPoint` = 1 copper; "Repair all" restores every
  equipped item to full for the total cost (button disabled when nothing to
  repair or unaffordable).
- Mechanics stay pure: vendor/equipment functions take the player object and
  an injected `itemOf` lookup; all mutations happen in place on
  `state.player` (`equipment`, `durability`, `inventory`, `money`).

### 5.12 Mining and professions

- **Professions** are data-driven (`professions[]`: id, name, icon,
  `learnCost`, description). The player's learned professions live in
  `player.professions` (id → skill level, or `null` if not learned).
- **Learning:** an NPC with `trainsProfession` shows a **Professions** panel
  in its dialog (independent of the player's class). Kelsey Fargo, the
  `<Junior Mining Trainer>` (NPC 247226), teaches Mining for free. Learning
  deducts `learnCost` (0 = free) and sets the skill to 0.
- **Ore deposits** (`nodes[]`): in Northshire Abbey — Poor Copper Vein
  (object 562111, Mining 1+) and Copper Vein (object 1731, Mining 1+), both
  with Wowhead-sourced loot tables (Copper Ore 96%; Rough Stone 43%/92%;
  rare gems from the Copper Vein: Pyrite 3%, Malachite/Shadowgem/Tigerseye
  1.1% each); in the Valley of Trials (v0.22.0) — `valley-copper-vein`
  (object 1731, no skill minimum) with foreverwiki's table (Copper Ore always;
  Rough Stone 44% 1–2; Malachite/Tigerseye/Shadowgem 1% each). Distinct
  keys keep the tables and depletion state per-zone.
- **Mining loop:** each `[Mine]` click is one swing — it rolls the node's
  loot table immediately and spends one of the node's 3 charges. Requirements
  (`Mechanics.canMine`): Mining learned, a **Mining Pick** in the pack, and
  mining skill ≥ the node's `skillReq`. The pick (item, 10c at Brother Danil,
  Kelsey Fargo — v0.24.0 — or Norzsh) is not consumed.
- **Depletion & respawn:** after the last charge the node depletes, sets a
  respawn timestamp (`readyAt = now + respawnSec×1000`, 120 s), and shows a
  live countdown in the location list. Once the timer passes, the node
  recharges to full charges. Node state (`state.nodes`: key → `{ charges,
  readyAt }`) persists in the save.
- **Mining skill:** depleting a node grants +1 mining skill (once per
  depletion, capped at `miningSkillCap` = 15). Skill gates higher-tier nodes.
- **Profession books** (unique, `maxcount: 1`, from the quest 91743 reward
  choice): *Mining for Dummies* (247840), *Wild Harvest* (247841), *Pelt
  Collecting for Beginners* (247846). Real Wowhead tooltip: "Use: Increases
  your Mining skill by 2. Cannot raise Mining skill over 15. You will learn
  Mining if it is not already trained…". Implemented via `Mechanics.useProfessionBook`
  → the book is consumed, teaches the profession if untrained, then +2 skill
  capped at the profession's `skillCap`. Only Mining is implemented in the
  prototype; the Skinning/Herbalism books render a disabled `[Use]` button.
  The "cannot know two other professions" learning gate is unreachable here
  (one profession exists) — see `docs/TODO.md`.
- Ores are sellable goods (`type: "goods"`, `maxcount: 20`, real `sellprice`,
  no vendor `cost`): Copper Ore 5c, Rough Stone 2c, Pyrite 1c, Malachite 15c,
  Tigerseye 1s, Shadowgem 2s 50c.
- Invented pacing values (charges = 3, respawn = 120 s, skill cap = 15) are
  tracked in `docs/TODO.md`.

### 5.13 Gathering (quest objects, v0.29.0)

Quest-object nodes (`gather: true`) reuse the mining machinery — charges,
respawn timer, `state.nodes` persistence — but are **ungated**: no
profession, tool, or skill check (`Mechanics.gatherNode`, no `canMine`
equivalent) and no skill gain on depletion. Valley of Trials gathers
(foreverwiki quest objects):

- **Cactus Apple** (object 171938): 3 charges, 60 s respawn; always drops
  1 × Cactus Apple (quest item 11583) — feeds quest 4402.
- **Thazz'ril's Pick** (object 178087): **unique** — 1 charge,
  `respawnSec: 0` means the object never comes back; always drops
  Thazz'ril's Pick (item 16332) — feeds quest 6394.
- **Abandoned Training Weapon** (object 673476): 6 charges, 120 s respawn;
  always drops 1 × Abandoned Training Weapon (item 277653) — feeds quest
  97279 (collect 6).

Objects only yield what an active quest wants: if no active quest needs
the node's quest items (`collectNeedFor` = 0) the `[Gather]` click leaves
the object untouched — important for unique nodes, where a wasted swing
would be permanent. Loot that lands follows the same quest-item cap as
combat/mining loot (§5.5), and turn-in consumes the collected items.

Charge/respawn pacing (3/60 s, 1/never, 6/120 s) is invented — foreverwiki
publishes neither — and tracked in `docs/TODO.md`.

Quests may also carry item fields beyond `itemChoices` (§6.3):
`grantItems` (handed over on **accept**, e.g. Foreman's Blackjack for
quest 5441), `removeItems` (taken back on **turn-in** — the blackjack is
returned), and `rewardItems` (fixed rewards granted on turn-in, e.g.
10 × Cactus Apple Surprise for quest 4402).

## 6. Data model

Static data lives in **one JSON file per location**:

- `data/northshire-abbey.json` — the **base file**: globals (`classes`,
  `races`, `skills`, `professions`) plus the Northshire Abbey location content.
- `data/goldshire.json` — location content only (`location`, `npcs`, `mobs`,
  `items`, `quests`, `nodes`); no globals.
- `data/valley-of-trials.json` — location content only, same shape as
  Goldshire's (v0.20.0); `source` points at foreverwiki; quests landed in
  v0.21.0 and one mining node in v0.22.0.

`js/data.js` fetches all files at startup, tags every per-location entry with
its source `location` id, and merges everything into one flat dataset. The UI
filters NPCs/mobs/nodes per location via `GameData.npcsAt/mobsAt/nodesAt`;
flat lookups (`npcById`, `itemByKey`, …) stay unambiguous because wowheadIds
and item keys are globally unique across files. Quest chains may span files
(e.g. quest 54 is accepted at the abbey, turned in at Goldshire) — all quests
live in the base file for now.

Base file shape:

```jsonc
{
  "version": 6,
  "source": "https://www.wowhead.com/forever",
  "location": {
    "id": "northshire-abbey",
    "name": "Northshire Abbey",
    "zone": "Elwynn Forest",
    "wowheadZoneId": 12,
    "description": "The abbey of Northshire stands quiet above the valley, while kobolds raid the fields below.",
    "picture": "assets/northshire-abbey.jpg",
    "pictureCaption": "Northshire Abbey, Elwynn Forest",
    "exits": [
      { "to": "northshire-valley", "name": "Northshire Valley", "unlocked": false },
      { "to": "goldshire", "name": "Goldshire", "unlocked": true }
    ]
  },
  "classes": [ /* see 6.5 */ ],
  "races": [ /* see 6.5 */ ],
  "skills": [ /* see 6.5 */ ],
  "professions": [ /* see 6.6 */ ],
  "nodes": [ /* see 6.6 */ ],
  "npcs": [ /* see 6.1 */ ],
  "mobs": [ /* see 6.2 */ ],
  "quests": [ /* see 6.3 */ ],
  "items": [ /* see 6.4 */ ]
}
```

Location-only files carry the same `location`/`npcs`/`mobs`/`items`/`quests`/
`nodes` keys but no globals `classes`/`races`/`skills`/`professions` (and no
`version`/`source` — those come from the base file).

### 6.1 NPC

```jsonc
{
  "wowheadId": 197,              // id on wowhead.com/forever
  "name": "Marshal McBride",
  "title": null,                 // e.g. "Weaponsmith"
  "type": "questgiver",          // questgiver | trainer | vendor | repairer | spirithealer | neutral
  "trainsClass": null,           // e.g. "warrior" => shows skill shop for warriors
  "trainsProfession": null,      // e.g. "mining" => shows profession panel (§5.12)
  "shop": null,                  // vendor: buy list — item key strings or
                                 //   {key, price?, count?} objects (§5.11)
  "repairs": false,              // vendor: offers "Repair all"
  "coords": [48.8, 41.6],        // Wowhead map coords (flavor/reference only)
  "dialogue": "The kobolds grow bolder by the day…",  // static flavor
  "questIds": [7, 15, 21, 54, 91758, 96627],
  "implemented": true            // true <=> ≥1 working interaction: an
                                 //   implemented quest offered or turned in
                                 //   (ids resolve cross-zone), class/profession
                                 //   training with skill data, a shop, or
                                 //   repairs; false => dialogue only. Quest
                                 //   flags (§6.3) are the engine-enforced ones;
                                 //   NPC flags document the same rule.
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
  "spawnCount": 31,              // live population (v0.19.0); forevermastery spawn points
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
  "reputation": { "stormwind": 100 },   // faction => points; awarded on turn-in (v0.16.0)
  "itemChoices": null,           // or [[<itemId>, <count>], …] — player picks one
  "rewardItems": null,           // or [{ "item": "cactus-apple-surprise",
                                 // "count": 10 }] — fixed grants on turn-in (v0.29.0)
  "grantItems": null,            // or [{ "item": …, "count": … }] — handed over
                                 // on accept, e.g. Foreman's Blackjack (v0.29.0)
  "removeItems": null,           // or [{ "item": …, "count": … }] — taken back
                                 // on turn-in, e.g. the returned blackjack
  "objectives": [
    { "type": "kill", "target": 6, "count": 10 },     // target = mob.wowheadId
    { "type": "talk", "target": 197 },                // target = npc.wowheadId
    { "type": "collect", "target": "cactus-apple", "count": 10 }  // item key
  ],
  "summary": "Kill 10 Kobold Vermin, then return to Marshal McBride.",
  "implemented": true
}
```

### 6.4 Item

Item keys are **string slugs** used consistently across loot tables,
`itemChoices`, vendor `shop` lists, and the inventory. Wowhead numeric ids are
kept as metadata. Icons are local paths under `assets/icons/` (downloaded from
`wow.zamimg.com` — see §3).

```jsonc
{
  "key": "bastard-sword",
  "wowheadId": 1194,
  "name": "Bastard Sword",
  "quality": 1,                  // 1 common … 5 epic (Wowhead quality scale)
  "type": "equipment",           // equipment | goods | quest | junk | token | reward
  "icon": "assets/icons/inv_sword_12.jpg",
  "cost": 109,                   // vendor buy price (copper); absent = not sold
  "sellprice": 20,               // vendor sell value (copper); absent = unsellable
  "slot": "weapon",              // weapon | shield | chest | waist | legs | feet | wrists | hands | back
  "dmgMin": 5, "dmgMax": 8,      // weapon damage roll
  "speed": 3.0,                  // weapon speed (seconds)
  "dps": 2.17,                   // (dmgMin+dmgMax)/2 / speed — added to player hits
  "armor": null,                 // shields/armor: mitigation points (§5.11)
  "dura": 30,                    // max durability points (absent = no wear)
  "maxcount": null,              // stack limit (default 99; 1 = unique)
  "reqLevel": 1,                 // equip/use level requirement
  "use": { "prof": "mining", "skillGain": 2 }  // profession-book effect (§5.12)
  // Edibles instead carry a consumption effect (§5.7):
  //   "use": { "hp": 61, "sec": 18 }     food: heal-over-time buff
  //   "use": { "mana": 151, "sec": 18 }  drink: mana-over-time buff (mages only)
}
```

Quest/junk/goods items omit slot/combat fields; `maxcount: 1` marks uniques
(e.g. profession books, which additionally carry a `use` effect).

### 6.5 Class, race and skill

```jsonc
// classes[]
{
  "id": "warrior",
  "name": "Warrior",
  "icon": "assets/icons/classicon_warrior.jpg",
  "resource": "Rage",
  "description": "A master of arms…",
  "startingSkills": ["heroic-strike"]
}

// races[]  (no icon — the item-icon CDN has no race portraits)
{
  "id": "human",
  "name": "Human",
  "wowheadRaceId": 1,
  "startingLocation": "northshire-abbey",  // location id new characters of this race begin in (v0.20.0)
  "description": "Adaptable and ambitious. …"
}
// Orc: { "id": "orc", "name": "Orc", "wowheadRaceId": 2,
//        "startingLocation": "valley-of-trials", ... }

// skills[]  (warrior values scaled from Wowhead Forever rank-1 abilities;
//            mage values captured from the Forever-tuned spellbook pages;
//            tuition prices = verified Forever trainer costs, v0.14.1)
{
  "id": "rend",
  "name": "Rend",
  "icon": "assets/icons/ability_gouge.jpg",
  "wowheadId": 772,              // spell id on wowhead.com/forever
  "class": "warrior",
  "reqLevel": 4,
  "rageCost": 10,               // warrior skills: rageCost; mage spells: manaCost
  "priceCopper": 100,            // trainer price; 0 = starting skill
  "desc": "Wounds the target…",
  "effect": { "type": "rend", "damage": 5, "ticks": 3 }
}
```

Effect types understood by `mechanics.useSkill`: `heroic-strike`, `buff`
(battle-shout), `rend`, `charge` (stun), `thunderclap` (slow), `hamstring`
(slow), `sunder` (armor reduce), `demoralizing` (mob damage down); mage
(v0.11.0): `fireball` (direct + burn DoT), `frostarmor` (battle armor),
`frostbolt` (direct + slow), `fireblast` (instant direct), `arcane-missiles`
(multi-round channel), `frostnova` (direct + root).

### 6.6 Profession and ore node

```jsonc
// professions[]
{
  "id": "mining",
  "name": "Mining",
  "icon": "assets/icons/inv_pick_02.jpg",
  "learnCost": 0,                // copper; 0 = free
  "skillCap": 15,                // max skill (books and node depletion respect it)
  "desc": "Extract ore from mineral deposits. …"
}

// nodes[]  (ore deposits and gathering objects in the location)
{
  "key": "copper-vein",
  "wowheadId": 1731,             // object id on wowhead.com/forever
  "name": "Copper Vein",
  "skillReq": 1,                 // minimum mining skill to mine (mining nodes)
  "gather": true,                // absent/false = mining node; true = ungated
                                 // quest-object node (§5.13, v0.29.0)
  "charges": 3,                  // swings/gathers before depletion
  "respawnSec": 120,             // seconds until recharge; 0 on a gather
                                 // node = unique object, never returns
  "loot": [                      // same shape as mob loot tables (§6.2)
    { "item": "copper-ore", "chance": 0.96, "min": 1, "max": 1 },
    { "item": "rough-stone", "chance": 0.43, "min": 1, "max": 2 }
  ]
}
```

NPCs link to professions via `trainsProfession` (§6.1); the player's learned
levels live in the save (`player.professions`, §6.7) and per-node charge/
respawn state in `state.nodes`.

### 6.7 Save game (`localStorage`)

Key: `idlewow.save.v1` (the save *contents* carry a `version` field, now 3).
Value (JSON):

```jsonc
{
  "version": 3,
  "savedAt": 1770000000000,
  "player": {
    "name": "Albert",
    "gender": "male",
    "race": "human",              // null => unchosen (pre-v0.9.0 saves backfilled)
    "class": "warrior",          // null => creation overlay on next load
    "skills": ["heroic-strike"],
    "professions": { "mining": 2 },  // profession id => skill | null
    "level": 1,
    "xp": 0,
    "hp": 100,
    "feed": null,                // active food buff { perSec, hpLeft, frac, until } | null (v0.10.0)
    "mana": 0,                   // current mana; mages only (v0.11.0)
    "drink": null,               // active drink buff { perSec, manaLeft, frac, until } | null (v0.11.0)
    "money": 0,                  // copper
    "reputation": { "stormwind": 435 }, // faction => standing points (v0.16.0)
    "inventory": { "melted-candle": 2 },
    "equipment": { "weapon": "bastard-sword" },  // slot => item key
    "durability": { "bastard-sword": 30 },       // item key => current points
    "location": "northshire-abbey"
  },
  "nodes": {                     // ore node key => state
    "copper-vein": { "charges": 2, "readyAt": 0 }  // readyAt: respawn epoch ms (0 = ready)
  },
  "mobs": {                      // mob wowheadId => state (v0.19.0)
    "103": { "remaining": 0, "readyAt": 1734100000000 }  // missing = full population
  },
  "quests": {
    "7": { "state": "active", "progress": { "kill:6": 3 } }
    // state: active | ready ; completed quests move to:
  },
  "completedQuests": [783],
  "stats": { "kills": 12, "defeats": 1 }
}
```

- Saved after every state-changing action (fight, accept, turn in, loot,
  skill purchase, creation, buy/sell, equip/unequip, repair, mine, learn
  profession) and by the one-second regen tick while it heals.
- Loaded at startup; a **Characters** button opens the roster overlay (§5.9)
  for switching between, deleting, and creating characters. There is no
  global reset; deleting the last character returns to creation.
- Older saves are **migrated in place**, never dropped: v1 → v2 adds
  `equipment`/`durability`; v2 → v3 adds `player.professions` (default
  `{ mining: null }`) and `nodes` (default `{}`) — existing characters keep
  class, skills, money, and inventory. Saves missing
  `name`/`gender`/`class`/`skills` get those filled in, and unclassed saves
  re-open the creation overlay. Saves without `player.location` (pre-v0.8.0
  multi-location) default to `northshire-abbey`, and saves without
  `player.race` (pre-v0.9.0) default to `human` — both backfilled in
  `migrate()` without a SAVE_VERSION bump. Saves without `player.feed`
  (pre-v0.10.0) default to `null`, likewise backfilled. Saves without
  `player.mana`/`player.drink` (pre-v0.11.0) default to `0`/`null`,
  likewise. Saves without `player.reputation` (pre-v0.16.0) default to
  `{}`, likewise. Saves without `mobs` (pre-v0.19.0) default to `{}`
  (every mob type at full population), likewise.
- Max HP and damage are derived from level (not saved).

**Character roster key:** `idlewow.chars.v1` holds an array of full save
objects (same shape as above) for every completed character *except* the
active one; the newest entry (`savedAt`) is the character most recently
switched away from. Deleting the last character (with confirm) clears both
keys and re-opens creation.

## 7. UI specification

Single-page app, no frameworks. Text and buttons; real Wowhead icons (items,
skills, classes) as small `<img>` elements; a real photograph for the location
picture. Overlays (combat, character creation) are the only modals.

### 7.0 Character creation overlay

Shown on first start (and when choosing **New Character** from the roster).
Fields: name input, gender radios, race cards (name + description; Human and
Orc, no icon), class cards (icon + name + resource + description).
`[Begin Adventure]` stays disabled until valid; invalid submits show an
inline error. The overlay covers the whole screen and blocks the game behind
it.

### 7.0.1 Characters overlay

Opened from the header's **Characters** button (replaces the old Reset).
Lists each roster character as a row — `Name, Level N Race Class` plus a
"last saved" line — with **Play** and **Delete** buttons, then a **New
Character** button. Deleting asks for confirmation and affects only that
character.

### 7.1 Layout

```
+---------------------------------------------------------------------+
| IDLE WOW — Northshire Abbey   [icon] Albert (Human Warrior)  Lv 1  HP 100/100|
| XP 0/200   Money 0c                          [Quest Log] [Inventory]|
+---------------------------------------------------------------------+
| [picture: assets/northshire-abbey.jpg — Northshire Abbey]            |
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
| Resources                                                          |
| ┌────────────────────────────────────────────────────────────────┐ |
| │ Poor Copper Vein      3/3 charges · Mining 0+         [Mine]   │ |
| │ Copper Vein           respawns in 87s              [Depleted]  │ |
| └────────────────────────────────────────────────────────────────┘ |
|                                                                     |
| Exits: [Northshire Valley (locked)] [Goldshire]                     |
+---------------------------------------------------------------------+
| Log                                                                 |
| > You attack Kobold Vermin for 10. It attacks you for 5.            |
| > You slain Kobold Vermin! +30 XP. Loot: Melted Candle.             |
+---------------------------------------------------------------------+
```

The most recent log line is also pinned in a banner at the top of the screen
(color-matched). On narrow screens the People/Creatures columns stack
vertically. The header also shows `Mana x/y` for mages (hidden for warriors,
v0.11.0), reading `Mana x/y (+N/s)` while a drink feeds.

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
| • [icon] Heroic Strike (Lv 1 · 15 rage)         ✓ Learned           |
| • [icon] Battle Shout (Lv 1 · 10 rage) — 10c   [Learn — 10c]       |
| • [icon] Rend (Lv 4 · 10 rage) — 1s             Requires level 4    |
```

If the NPC trains a profession (`trainsProfession`), a **Professions** panel
is shown as well (any class — e.g. Kelsey Fargo, Junior Mining Trainer):

```
| Professions:                                                       |
| • [icon] Mining — Extract ore from mineral deposits.                |
|   [Learn Mining — Free]     (or: ✓ Learned — skill 2/15)           |
```

If the NPC is a vendor (`shop` list), a **[Browse wares]** button appears
below the quests and opens the **shop view** (replaces the NPC view, with a
`[Back]` that returns to the NPC):

```
+---------------------------------------------------------------------+
| Janos Hammerknuckle                                  [Back]          |
| Weapons and repairs.                                               |
|                                                                     |
| Buy:                                                               |
| • [icon] Bastard Sword — 1g 9s 9c       [Buy — 1g 9s 9c]          |
| • [icon] Shortsword — 56c               [Buy — 56c]               |
|                                                                     |
| Sell:                                                              |
| • [icon] Melted Candle ×1 — 1c               [Sell — 1c]           |
|                                                                     |
| [Repair all — 3c]     (vendors with repairs: true)                 |
+---------------------------------------------------------------------+
```

Buy rows show price and disable when unaffordable, at the stack cap ("Pack
full"), or when the remaining stack room is below a pack deal's `count`
("Not enough pack room"); pack rows are labelled "Buy 5 — 25c" (v0.23.0,
§5.11). Sell rows list every pack item with a sell price (equipped items are
excluded — see §5.11).

### 7.3 Quest log view

Lists active and ready quests with full objective progress and summaries;
completed quests are listed separately (collapsed); a **Reputation** section
lists every faction with standing above zero (v0.16.0). `[Back]`.

### 7.4 Inventory view

Two sections: **Equipped** (slot → item with icon, name, and a durability readout
e.g. `29/30`; broken items styled red; `[Unequip]`) and **Pack** (item with
icon, name, ×quantity, stats line, `[Quest]` marker; `[Equip]` for equippable
items — disabled below `reqLevel` — `[Use]` for profession books (disabled
with a tooltip when the taught profession is unavailable), and `[Sell — Nc]`
for sellable goods). `[Back]`.

### 7.5 Combat overlay

```
+---------------------------------------------------------------------+
| You vs. Kobold Vermin                                               |
| [icon] Albert                [icon] Kobold Vermin                  |
| HP [██████████----] 84/100   HP [██████------] 33/55                |
| Rage [████--------] 40/100                                          |
| [icon Heroic Strike 15] [icon Battle Shout 10]  … (disabled if !canUse)|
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
- Views are swapped in place (location / npc / shop / questlog / inventory);
  the only overlays are combat and character creation.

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
    mechanics.js          # tick combat sessions, skills, XP/leveling, loot,
                          #   vendor/equipment/durability (pure, RNG & itemOf injected)
    ui.js                 # rendering + event wiring, creation, trainer & shop views
  assets/
    northshire-abbey.jpg  # location picture (Wowhead/Blizzard art, 1280×720)
    icons/                # real item/skill/class icons (wow.zamimg.com, local copies)
  data/
    northshire-abbey.json # extracted static data (see §6)
  docs/
    idea.md
    spec.md               # this document
    TODO.md               # invented values & data assumptions to verify
```

Releases are versioned (semantic): bump `js/version.js` **and** the `?v=`
cache-busting strings in `index.html` (CSS, scripts, location picture), then
add a `CHANGELOG.md` entry. The data JSON, icons, and any future assets get
their `?v=` token from `GAME_VERSION` at runtime (`data.js`, `iconImg`), so
they need no manual edit. The footer shows `Idle WoW vX.Y.Z` with a link to
the changelog.

### 8.3 Persistence

- `localStorage` key `idlewow.save.v1` (§6.7).
- Save on every mutation; load on startup and **migrate older schema versions
  in place** (v1 → v2 adds equipment/durability; missing character fields are
  filled in). Only saves from an incompatible major version are ignored.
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
  `questXp`, `applyXp`, `rollLoot`. Unit-testable in isolation; the UI drives
  the timers.
- All tunable constants (damage formulas, XP curve, loot chances, rage rates,
  tick durations) live in one `CONFIG` object at the top of `mechanics.js`.
  Reward scaling is centralized too: `mobMoneyMult`, `mobXpMult`, and
  `questXpMult` (all `1` = WoW: Forever) multiply mob money, mob XP, and quest
  XP at their sources (v0.15.0).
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

Trainers: 198 Khelden Bremen (49.6, 39.4, `<Mage Trainer>` — mage skill shop),
911 Llane Beshere (50.2, 42.2, `<Warrior Trainer>` — warrior skill shop),
915 Jorik Kerridan (50.4, 40.0), 925 Brother Sammuel (50.2, 42.0), 247227
Riley Peltskinner (47.0, 39.8), 247223 Nancy Songflower (52.4, 43.8),
247226 Kelsey Fargo (47.2, 32.6, `<Junior Mining Trainer>` — teaches Mining,
ends quest 91745; v0.24.0: also sells Mining Pick 10c, Blacksmith Hammer 18c,
and Apprentice's Mining Pack 25c per his foreverwiki Store table).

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
| 91745 | Mining Consultant | 3 (1) | Paxton → Kelsey Fargo | Talk to Kelsey Fargo | 25 XP |
| 91758 | Follow That Kobold! | 4 (1) | McBride → Sternblade | Talk to Tordrin Sternblade | 35 XP |
| 21 | Skirmish at Echo Ridge † | 5 (1) | McBride → McBride | Kill 12 Kobold Laborers | 450 XP, choice: 2186 / 2691 / 11192 |
| 6 | Bounty on Garrick Padfoot | 5 (2) | Willem → Willem | Kill Garrick Padfoot (bring his head) | 335 XP, choice: 6076 / 60 / 3070 |
| 54 | Report to Goldshire † | 5 (1) | McBride → **Dughan (Goldshire)** | Talk to Marshal Dughan | 230 XP, choice: Pikeman Shield |

† Quest chains via the optional `reqQuest` field: 21 requires 15, and 54
requires 21 — the Echo Ridge chain ends by sending the player to Goldshire
(the first cross-location turn-in).

Data-only (not offered in prototype): 18 Brotherhood of Thieves (Defias camp
out of area), 1598 The Stolen Tome, 3904/3905 Milly's quests, 5623 In Favor of
the Light, 91772 Shhh! We're Hunting Kobolds (click-to-follow-tracks objective
unsupported; race/class limits unenforceable — see docs/TODO.md), 96627 The
Adventurer, class letters, 345/346 (lv 20+), 92124 Book Inventory
(gather-type), 91752 The Big Picture (mine in Northshire Valley, out of
scope).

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
4. **Combat** — fight resolution, XP/leveling, loot, money; log output.
5. **Persistence** — localStorage save/load/reset.
6. **Deploy** — GitHub Pages from `main`; verify at
   `https://atennapel.github.io/llm-playground/idle-wow/`.
7. *(Stretch)* Repeat-fight toggle (idle flavor), vendor shops, first exit
   (Northshire Valley) as a second location.

## 11. Test checklist (prototype acceptance)

- [x] Location shows all NPCs and mobs from the data file + location picture.
- [x] First start shows the creation overlay; name/gender/race/class required;
      header shows `<icon> Name (Race Class)` afterwards.
- [x] Can accept A Threat Within → talk to McBride → quest becomes ready →
      turn in → 40 XP granted, level bar updates.
- [x] Fighting Kobold Vermin: tick-based session, rage builds per hit,
      Heroic Strike / Battle Shout usable mid-fight, grants XP + loot; kill
      progress increments quest 7.
- [x] Withdraw keeps session HP; defeat sets HP to 25%. (Rest was removed in
      v0.10.0 — recovery is passive regen + food, §5.7.)
- [x] Warrior skill tree: Heroic Strike free at creation; buy Rend, Charge,
      Thunder Clap, Hamstring, Battle Shout, Sunder Armor, Demoralizing Shout
      from a trainer; level/affordability gating; buying deducts copper and
      adds the skill. Llane Beshere (abbey) and Lyria Du Lac (Goldshire) open
      the warrior shop; Khelden Bremen is now the `<Mage Trainer>`.
- [x] Collecting 8 Tough Wolf Meat from Timber Wolves completes quest 33.
- [x] Reward choice presented on turn-in; chosen item enters inventory.
- [x] Level up at 200 XP: full heal, stats increase, log message.
- [x] Reload page: name, class, skills, level, XP, HP, money, inventory, quest
      states restored; unclassed save re-opens creation.
- [ ] Characters roster (v0.14.0): header button opens the roster; Play
      switches characters, Delete (confirm) removes one, New Character keeps
      the current one on the roster; deleting the last returns to creation.
- [x] Mining: learn Mining from Kelsey Fargo (free); Mining Pick required;
      node skill gating (Copper Vein at Mining 1+); 3 charges per vein;
      depletion → 120 s respawn countdown → recharge; +1 skill per depleted
      vein (cap 15); ore loot rolls per swing; ores sellable at vendors.
- [x] Mining Consultant (91745): accept from Brother Paxton → talk to Kelsey
      Fargo completes the objective → turn in at Kelsey Fargo → 30 XP.
- [x] Profession books: reading consumes the book, teaches an untrained
      profession, +2 skill capped at 15; refused (book kept) at cap or for
      unavailable professions (Skinning/Herbalism books show disabled `[Use]`).
- [ ] Locked exits are disabled (Northshire Valley); unlocked exits render
      Travel buttons that move the player (blocked during combat).
- [ ] Goldshire shows only its own NPCs/mobs/nodes; the location persists
      across reloads; the location picture + caption update per location.
- [x] Passive regen: +1 HP/s out of combat (all locations), none during
      combat; `[Rest]` button is gone.
- [x] Food: eating at <max HP logs the effect and shows `(+N/s)` in the
      header; heal-over-time stacks with regen and caps at max; eating at full
      HP is refused (item kept); a second meal replaces the first; an active
      feed survives reloads and pays its remainder at expiry ("You finish your
      meal.").
- [x] Mage class (v0.11.0): creation card with real class icon; header shows
      `Mana x/y` (hidden for warriors); fight start = full mana; spell buttons
      show mana cost and disable when short; no in-combat regen; OOC regen
      runs alongside HP; level-up refills. Khelden Bremen `<Mage Trainer>`
      sells Frostbolt/Fire Blast/Arcane Missiles/Frost Nova (Fireball + Frost
      Armor are free starting skills). Combat effects: Fireball burn ticks,
      Frost Armor battle-armor line, Frostbolt slow, Fire Blast instant,
      Arcane Missiles per-round channel ticks, Frost Nova root (rooted mob
      never attacks).
- [x] Drinks: Use enabled in inventory (mages); refused at full mana and for
      non-mages; mana-over-time ticks with header `(+N/s)`; second drink
      replaces the first; item consumed on use.
- [ ] Quest chain 15 → 21 (req 15) → 54 (req 21): 54 is accepted at the
      abbey, turned in at Marshal Dughan in Goldshire → Pikeman Shield.
- [ ] Goldshire vendors work: Farley (food/drink), Tharynn (supplies/tools),
      Nordun (bows/blunderbusses/ammo + repairs); repairers Corina/Kurran/
      Krighton offer repairs only.
- [ ] Goldshire mobs fight + drop loot; the Goldshire Copper Vein mines.
- [ ] Works on mobile-width viewport (columns stack).
- [ ] Orc + Valley of Trials (v0.20.0): creation offers Human and Orc; an Orc
      character begins in the Valley of Trials (Durotar) with the arrival log
      line; the Valley lists 7 mobs with `n/N here` populations (Sarkoth is
      unique and drops the Mangled Claw), 26 NPCs (Frang/Mai'ah class-train,
      Norzsh teaches Mining, Kzan/Huklah/Rarc repair), and 50 items (10 of
      them v0.21.0 quest rewards, 20 v0.27.0 armor wares); the Razor Hill
      exit is locked; Human characters still start at the abbey.
- [x] Valley quest chain (v0.21.0, smoke-tested): Gornek offers Cutting
      Teeth (kill 10 Mottled Boars → reward choice + Orgrimmar/Darkspear
      rep); Sting of the Scorpid gated behind Cutting Teeth (collect 10
      Scorpid Worker Tails); Sarkoth claw turn-in at Hana'zua unlocks part 2
      (talk Gornek); Zureetha's Vile Familiars needs level 2; Ruzan's Vile
      Familiars part 1 → part 2 talk at Zureetha; the 12 tablet/parchment
      quests deliver to the Valley trainers (talk objectives, gated behind
      Cutting Teeth); skeleton quests are never offered; all objective
      targets, reward keys, and icons resolve (152-check smoke suite).
- [x] No console errors; `prefers-reduced-motion` disables CSS animations.