# idle-wow — TODO & data assumptions

Data points in the game that are **not** verbatim Wowhead Forever data:
invented values, guesses, or design decisions. Correct these against the real
game / source when possible. (Everything else in `data/northshire-abbey.json`
and `data/goldshire.json` comes from wowhead.com/forever pages extracted
2026-12-11/12; `data/valley-of-trials.json` comes from foreverwiki.net
pages extracted 2026-12-13 — see the Valley of Trials section below.) Player
feedback / UI & bug tasks are tracked in the **Player feedback** section below.

## Player feedback (2026-12-13)

- [x] **WoW-style level / HP / XP header** (merged with "Move utility buttons
  to the top" — one header restyle) — DONE in v0.12.0: level inside a
  circle before the bars; HP red bar on top, XP purple bar below (both
  WoW-style unit frame bars with overlaid numbers); mana got a matching
  blue bar for mages (hidden for warriors); Quest Log / Inventory / Reset
  moved up into the header top row (the location action bar now only shows
  exits).
- [x] **Bug: quest items are not removed on quest completion** — DONE in
  v0.11.1: `completeQuest` removes exactly the required count of each
  collect objective via `Mechanics.removeItems` (logs "You hand over N ×
  …"), fixed together with the excess-drop bug below (unified quest-item
  rule, see the item below).
- [x] **Quest-state icons on questgivers** — DONE in v0.13.0: WoW-style
  `?` / `!` markers in front of NPC names in the People list, first match
  wins: yellow `?` (ready quest turns in here) → yellow `!` (quest can be
  accepted here) → gray `?` (active quest tied to this NPC as giver or
  turn-in) → gray `!` (quest here is level-locked), else nothing. Small
  inline SVGs in `ui.js` (`questIconFor` / `questMarkSvg`) since no Wowhead
  icons exist for these; each icon carries a tooltip + aria-label. Quests
  blocked only by a prerequisite quest (`reqQuest`) get no icon. The scan
  uses `npc.questIds` — the same source `renderNpc` offers quests from —
  so the icon always matches what talking to the NPC would show (incl.
  Kelsey Fargo listing Q91745).
- [x] **Bug: quest-item count in inventory ≠ count in quest text** — DONE in
  v0.11.1 with a unified rule (decision: excess drops do **not** land):
  - Quest items only drop while an active quest still needs them, capped at
    the remaining need (`ui.js` `collectNeedFor`); excess/superfluous drops
    simply don't drop (also fixes Garrick's Head dropping without Q6 active).
    Applied in both loot paths (combat `finishCombat` + `doMine`).
  - `progressCollect` now counts the `added` actually granted (pack-full
    safe), not `drop.count`.
  - Pack count can therefore never exceed quest progress; turn-in removes
    exactly the required count (see bug above). `questStatusLine`'s
    `Math.min` cap stays as a display safety net.
- [x] **Passive out-of-combat health regeneration instead of Rest button** —
  DONE in v0.10.0: Rest button removed entirely; `Mechanics.regenTick` heals
  `max(1, 1% max HP)` per second, out of combat only, in every location
  (hooked into the one-second idle tick; guarded by the combat session). Rate
  constants live in `CONFIG` (`regenPctPerSec`, `regenMinPerTick`). Supersedes
  the "Rest is Northshire-abbey-only" design decision below.
- [x] **Food/drink consumption boosts health regeneration** — DONE in v0.10.0
  as heal-over-time food + data-only drinks: edibles carry
  `use: { hp, sec }` (`Mechanics.useFood`); eating at full HP is refused, a
  second meal replaces the first, the buff ticks whole HP via a fractional
  accumulator, stacks with passive regen, caps at max, and survives reloads
  via an absolute `until` timestamp (expired buff pays its remainder, logs
  "You finish your meal."). Header shows `HP x/y (+N/s)` while feeding.
  Drinks carry `use: { mana, sec }` — data only at the time (their Use button
  was disabled); activated in v0.11.0 with the Mage class (§ Mage below).
  Tough Wolf Meat skipped (quest item). See the Recovery & food section
  below for value provenance.
- [x] **New class: Mage (mana-based)** — DONE in v0.11.0: `classes.mage`
  (resource Mana, Wowhead class id 8, real class icon), creation card, and
  `player.mana` pool `100 + 10×(level−1)` (full at fight start, OOC passive
  regen `max(1, 1% max mana)`/s, **no** in-combat regen, refilled on
  level-up). Six rank-1 spells with mana costs: Fireball + Frost Armor are
  free starting skills; Frostbolt (Lv 4), Fire Blast (Lv 6), Arcane Missiles
  (Lv 8, channel), Frost Nova (Lv 10, root) are bought from **Khelden
  Bremen, now `<Mage Trainer>`** — the warrior shop moved to **Llane
  Beshere, `<Warrior Trainer>`**. New combat mechanics: burn DoT, arcane
  channel ticks, root (rooted mobs skip their attack), battle-long +30
  armor. Drinks now work (`Mechanics.useDrink`, mages only — the inventory
  Use button is enabled). Mage auto-attack: shared `weapon` slot (staff),
  base damage works unarmed. See the **Mage (v0.11.0)** section below for
  invented values and follow-ups.
- [x] **Race selection at character creation** — DONE in v0.9.0: `races`
  array in the base data (Human only, Wowhead race id 1), race picker in the
  creation overlay, `player.race` in the save with a migrate default
  (`'human'`), validation in `updateCreateValidity`. No racial traits yet.
  (No race icon exists in the item-icon CDN, so the card is text-only.)
  Sets up future `reqrace` enforcement (quest 91772's blob already carries
  Dwarf/Gnome/Night Elf restrictions the engine can't check today).
- [x] **Character switcher — multiple characters per player** — DONE in
  v0.14.0. Roster model: every completed character is mirrored to a roster
  array under a new key `idlewow.chars.v1` (full save objects, keyed by a
  new `player.id`, newest first); the active character stays mirrored to the
  old key `idlewow.save.v1` so `load()` is unchanged. No SAVE_VERSION bump —
  `migrate()` backfills `player.id` for old saves, which join the roster on
  the next open/save (the existing single save becomes the first character).
  - Header **Reset** button replaced by **Characters**: an overlay lists
    every character (class icon, name, `Lv N Race Class`, "saved X ago")
    with **Play** and **Delete** (confirm; deleting the current character
    clears the active save and re-opens creation — the old Reset behavior),
    plus **New Character**, which parks the current one on the roster and
    opens a fresh creation overlay.
  - Switching fully resets session state (combat session cleared, NPC/shop/
    reward-choice state, log) and re-renders from the chosen save. Ore nodes
    and the feed/drink buffs are per-character (each roster entry is a full
    save, so node charges are not shared).
  - Creation overlay unchanged; it is now also the "new character" flow.
- [x] **Mob & resource counters + respawn timer when depleted** — DONE in
   v0.19.0: every mob type carries a live population (`spawnCount`); the
   Creatures list shows `n/N here`, a victory spends one spawn, and emptying
   a type disables its `[Fight]` button and starts a respawn timer
   (`CONFIG.mobRespawnSec` = 120s — **invented**, matching the node respawn;
   Forever documents no timers), after which the **full** population returns
   in one step (group model — individual per-spawn timers are not
   simulated). Depletion logs a line (singular wording for unique spawns
   like Garrick Padfoot); the countdown refreshes live each second. State is
   per character in `state.mobs` (wowheadId → `{ remaining, readyAt }`),
   backfilled by `migrate()` without a SAVE_VERSION bump. Withdrawals don't
   spend spawns — only kills do. Spawn counts verified via
   forevermastery.com NPC pages ("has N spawn points"), e.g. Forest Spider
   16, Garrick Padfoot 1 — **caveat:** that site labels them *Classic* data
   ("Forever moved a few creatures"), so re-verify if Forever ever
   publishes real numbers. Mining nodes were already modeled (charges +
   120s respawn); both now share the same "empty until respawns kick in"
   loop.
- [x] **Orc race + Valley of Trials starting location** — zone skeleton
   DONE in v0.20.0: Orc added to `races` (Wowhead race id 2) with a
   `startingLocation` field (Human → `northshire-abbey`, Orc →
   `valley-of-trials`); `beginAdventure()` now places the new character in
   the race's starting zone and logs the arrival. New
   `data/valley-of-trials.json`: 7 mobs, 26 NPCs, 11 items (foreverwiki-
   sourced — see the Valley of Trials section below for verified-vs-
   invented values). Quest chain shipped in v0.21.0 (next item).
- [x] **Valley of Trials quest chain** — DONE in v0.21.0: 31 quests in
   `data/valley-of-trials.json` — 21 implemented (9 core + 12
   tablet/parchment delivery quests) + 10 skeleton entries for deferred
   quests, plus 10 reward items (foreverwiki-verified stats/icons). Giver
   wiring: Gornek (16 quest ids), Kaltunk, Hana'zua, Zureetha Fargaze, and
   Ruzan flipped to `implemented: true`; the 7 class trainers are
   turn-in-only for the tablet quests. Tablet/parchment quests are
   approximated as plain talk objectives (no accept-grants-item support —
   see the Valley section below). Valley mining shipped in v0.22.0 (next
   item); Valley vendor wares shipped in v0.22.0 (Norzsh), v0.23.0
   (Duokna/Zlagk/Kzan), and v0.27.0 (Huklah/Rarc) (see section below).
- [ ] **Decide player death handling** — there is no death system yet: at
   0 HP a fight ends in `defeat` and the player survives at 25% max HP
   (`CONFIG.defeatHpFrac`), `stats.defeats` increments, and they stay where
   they stand — no corpse run, no graveyard release, no durability/money
   loss. Manual withdraw is milder still (keeps the HP the fight left you
   with). Decide the intended model: keep the "defeat ≠ death" simplification,
   or add real death with a spirit-healer release (the Northshire data has a
   Spirit Healer NPC, id 6491; the Valley's counterpart was excluded from
   the zone data for now — see the Valley section below), corpse retrieval,
   durability loss. Interacts with the Recovery & food section below and any
   future graveyard/release mechanics.
- [x] **Race icons on the character creation screen** — DONE in v0.31.0:
   race cards show the real race portraits in front of the race name.
   Foreverwiki carries no race pages (verified 2026-12-13: `/w/Orc/`,
   `/w/Race/Orc/`, `/w/Races/` etc. all 404) and Wowhead scraping is
   blocked, so the source is **warcraft.wiki.gg** — the retail
   character-creation race-select icons `Ui-charactercreate-races
   <race>-male.png` (64×64 RGBA PNG), located via the wiki's allimages
   API and stored as `assets/icons/raceicon_<race>.png` (the wiki's HTML
   pages sit behind a Cloudflare challenge, but `/images/` file URLs and
   `api.php` are open). Caveats: the **male** portrait is used for both
   genders; the images were verified by pixel analysis (orc = dark
   greenish, human = light warm) but not eyeballed — the implementing
   agent cannot view images.
- [ ] **Images for mobs, NPCs, and resource nodes** — the Creatures/People
   lists and the mining nodes are text-only (icons exist only for classes,
   skills, professions, and items today). Portraits would be nice, but the
   planned source is a dead end: **foreverwiki carries no creature / NPC /
   object portraits** (verified 2026-12-13 — creature infoboxes have no
   image, there is no `/creatures/` `/mobs/` `/objects/` section, the NPC
   index and the map JS carry no icon data, and the JSON-LD is
   breadcrumb-only; the only images on a creature page are the 18×18
   item-drop icons). So the item `assets/icons/<id>.png` convention does
   not apply, and Wowhead creature icons are blocked from scraping (403).
   Needs a different source or hand-drawn / SVG art — left open, blocked
   on sourcing.

## Valley of Trials (v0.20.0, v0.21.0)

Zone data sourcing: foreverwiki.net (Wowhead blocks scraping, 403). All mob /
NPC / item ids, names, levels, reactions, drop tables and coordinates were
verified against foreverwiki creature/NPC/item pages (fetched with a browser
User-Agent) on 2026-12-13. `location.wowheadZoneId: 14` (Durotar) verified via
web search — foreverwiki's own map id (1411) is its internal numbering, not
Wowhead's. Zone map is a crop of foreverwiki's Durotar map (`/maps/1411.jpg`).

- [ ] **Invented mob gold brackets** — verified from foreverwiki: Vile
   Familiar [2, 7] and Sarkoth [0, 0]. **Invented** conservative brackets:
   Mottled Boar [0, 2], Scorpid Worker [0, 3], Lazy Peon [0, 4]; critters
   (Adder, Hare) [0, 0]. Re-check against Forever loot tables when
   available. (Mob health/xp use the §CONFIG formulas `25+15×maxLevel` /
   `15×maxLevel` — same unverifiable formula as the other zones.)
- [ ] **spawnCount basis differs from v0.19.0** — the Elwynn/Goldshire
   counts came from forevermastery "N spawn points" pages; the Valley counts
   are foreverwiki **in-box counts** ("N/N here" semantics): Boar 64,
   Scorpid 55, Vile Familiar 35, Lazy Peon 14, Adder 4, Hare 8, Sarkoth 1
   (unique). Same UI semantics, different source basis.
- [x] **Quest chain** — DONE in v0.21.0: 31 quests in `quests` (21
   implemented + 10 skeletons). Giver wiring: Gornek 3143 (16 ids incl. the
   97279 skeleton), Kaltunk 10176, Hana'zua 3287, Zureetha Fargaze 3145
   (incl. 794/805 skeletons), Ruzan 5765 — all five flipped
   `implemented: true`; skeleton-only givers Galgar 9796, Canaga 5887, and
   Thazz'ril 11378 carry their deferred ids but stay `implemented: false`
   (inert — only `q.implemented` gates the UI). The 7 class trainers are
   turn-in-only. 10 reward items added (foreverwiki-verified stats,
   sellprices, duras, icons). Quest names/levels/prereqs/steps and XP from
   the foreverwiki quest pages; reward-item stats from the foreverwiki item
   pages.
- [ ] **Tablet/parchment quests approximated as talk objectives** — the 12
   delivery quests (2383, 3065, 3082–3090, 98575, 98576) really grant a
   tablet/parchment item on accept that the player carries to a trainer;
   the engine has accept-grant support since v0.29.0 (`grantItems`), but
   the tablet items themselves are not in the data — the foreverwiki ids
   on those pages are **quest** ids, not item ids — so they remain plain
   talk objectives ("Deliver the … to <trainer>").
- [ ] **Deferred Valley quests (5 skeletons)** — `implemented: false`
   placeholders with descriptive summaries: 787 The New Horde (giver Eitrigg
   3144 in Orgrimmar, out of zone), 794 Burning Blade Medallion (needs the
   Yarrog Baneshadow 3183 drop — he spawns in Durotar at (42.7, 53.0),
   north of the Valley, outside the area), 805 Report to Sen'jin Village
   (turn-in Master Gadrin 3188, out of zone), 1463 Earth Sapta + 1516 Call
   of Earth part 1 (Canaga's shaman sapta chain: needs class-gated and
   repeatable quests plus "can't take part 2" conflict rules; 1516 needs
   Felstalker Hooves from mob 3102, also outside the area). Out-of-zone
   givers/turn-ins (Eitrigg 3144, Master Gadrin 3188) have no NPC entries;
   the dangling ids in the skeletons are safe (`validate()` does no
   reference checks, skeletons are never offered). (4402, 5441, 6394,
   97279 shipped in v0.29.0; 5843 Welcome! shipped in v0.30.0.)
- [ ] **5843 Welcome! numbers invented** — foreverwiki records neither XP
   nor money for the quest ("XP unknown / Money unknown"; the Classic data
   has no source), so the data uses `xp: 0`, `money: 0` and no reputation.
   The voucher's source is likewise unknown on Forever ("No way to get this
   item is known yet"; retail: Collector's Edition promo) — the prototype
   grants one Valley of Trials Gift Voucher to every newly created Orc via
   `startingItems` on the race. Characters created before v0.30.0 do not
   get one retroactively.
- [ ] **Companion items are trophies** — the Welcome! rewards Diablo
   Stone / Panda Collar / Zergling Leash "teach you summon" a pet in
   retail; there is no pet system, so they are inert keepsakes. Foreverwiki
   lists the stone and leash as Junk and the collar as a Pet — all three
   are modeled as `junk` with no sellprice (wiki: cannot be sold).
- [ ] **1499 prereq approximated** — foreverwiki lists Vile Familiars
   (part 2)'s prerequisite as "one of: Piercing the Veil (1470)"; the data
   uses `reqQuest: 1485` (Vile Familiars part 1, same chain) because 1470
   is out of scope.
- [ ] **1485 spell reward skipped** — Vile Familiars (part 1) really
   rewards a spell (id 688); there is no spell-grant-on-quest-completion
   mechanic, so the quest grants XP only.
- [ ] **Quest money mostly 0** — foreverwiki shows "Money unknown" for 23 of
   the 25 implemented Valley quests (recorded as unverifiable rather than
   invented); 4402 (50c) and 6394 (1s 50c) are the two with measured money.
   Northshire quests use measured foreverwiki money (25/17/55c).
- [x] **"Darkspear" displays as "Darkspear Trolls"** — DONE in v0.25.0:
   `factionName()` now consults a `FACTION_NAMES` override map before
   falling back to capitalization; `darkspear` → "Darkspear Trolls"
   (foreverwiki's faction page name). `orgrimmar`/`stormwind` capitalize
   correctly, so they need no entry.
- [x] **Valley mining nodes** — DONE in v0.22.0: Copper Vein (foreverwiki
   object 1731) added as `valley-copper-vein` (no skill minimum, 3 charges,
   120s respawn) with foreverwiki's loot table, and Norzsh (267328) now also
   sells Mining Pick / Blacksmith Hammer / Apprentice's Mining Pack, so the
   pick is obtainable in-Valley. Caveats in the Valley mining section below.
- [x] **Valley vendor wares** — DONE in v0.23.0: the shop schema now models
   foreverwiki's **pack pricing** ("Xc for N" = the price buys a stack of N
   units at once) — `npc.shop` entries are legacy key strings (1 unit at the
   global `cost`), `{key, price}` (vendor-specific price), or
   `{key, count, price}` (pack deal). Packs are all-or-nothing (refused when
   unaffordable or when stack room < count). Added: Duokna (3158, 11 wares),
   Zlagk (3882, 12 packs of 5 — incl. 9 newly defined food/drink items with
   foreverwiki-verbatim use effects/reqLevels/icons), and Kzan Thornslash
   (3159, 8 weapons a few copper below the Abbey's global costs). Stack caps
   aligned with foreverwiki (arrows/shots 200, food/drink 20); item `use`
   effects are now `reqLevel`-gated like equipment. Caveats: foreverwiki's
   "must remain seated while eating/drinking" is not modeled (no seat
   mechanic); its fractional mana figures (Melon Juice 835.2, Sweet Nectar
   1344.6) are rounded to ints per the existing convention; Abbey's
   tough-hunk-of-bread keeps its Wowhead-Classic use (61hp/18s) while
   foreverwiki's Valley bread/jerky say 17hp/18s — both kept as-sourced.
- [x] **Huklah / Rarc wares** — RESOLVED in v0.27.0: both repairers now
   sell their foreverwiki Store-table wares — Huklah (3160) 12 cloth/leather
   pieces, Rarc (3161) 6 mail pieces + 2 shields — with armor, durability,
   sell prices, required levels, and icons from the foreverwiki item pages
   (every Store price matches the item page's vendor price). Notes: Rarc's
   buckler is "Dented Buckler (item level 3)" (item id 17183, 34c),
   distinct from the id-1166 Dented Buckler that is not in the DB;
   foreverwiki shares icon 134955 between both shields and Large Wooden
   Shield, and 132539/134583 with Soft Wool Boots / Battleworn Chain
   Leggings; shield `block` values (1 Block) remain unmodeled, consistent
   with the Abbey's Small Shield.
- [ ] **Skinning-only drops skipped** — mobs like the Scorpid have hide/
   meat drops, but there's no skinning profession yet, so only non-skin
   loot is in the tables. Revisit with the skinning profession.
- [ ] **Food items without `use` effects** — Tough Jerky / Chunk of Boar
   Meat / Melon Juice etc. are loot-only: foreverwiki lists no food effects,
   so no `use` field (no HP buff on consume yet for these).
- [ ] **NPC dialogue is authored flavor text** — foreverwiki NPC pages carry
   no quote field; every `dialogue` string in the zone file was written for
   the prototype, not extracted.
- [x] **`implemented` flag semantics diverge between files** — normalized
   in v0.28.0 under one rule, now verified violation-free across all three
   zone files: an NPC's flag is ≥1 interaction that works — a quest it offers
   or turns in that is itself `implemented` (resolved cross-zone, e.g.
   Dughan/quest 54), class/profession training with real skill data, a
   `shop`, or `repairs`. Abbey flips: Khelden Bremen + Llane Beshere `false`
   → `true` (mage/warrior trainers with full skill sets, matching spec
   §4.1 and the Valley's Frang/Mai'ah); Priestess Anetta, Drusilla La
   Salle, Milly Osworth, Tordrin Sternblade `true` → `false` (every quest in
   their questIds is a skeleton — same treatment as Valley's Galgar /
   Foreman Thazz'ril / Canaga Earthcaller; flip back when their quests
   ship). The four Abbey "Trainer"s with no trainsClass/trainsProfession
   (Jorik Kerridan, Brother Sammuel, Riley Peltskinner, Nancy Songflower),
   Dane Winslow (vendor with no shop), and the Spirit Healer stay `false`;
   Goldshire needed no changes. The engine only reads quest flags
   (`q.implemented` in ui.js), so NPC flags are documentation —
   behavior-neutral either way.
- [ ] **Mobs excluded from the zone data** — Den Grunt, Raider Jhash,
   Raider Kerr, Darkspear Elite, Shen'dorei Windwell, Dire Mottled Boar,
   Elder Mottled Boar, Minor Manifestation of Fire, Valley Spirit Healer
   (its wowheadId 6491 collides with the Northshire Spirit Healer), Rune
   Broker (id unverified), Thedda (lv 6, foreverwiki type "Unknown"). Add
   later with id-collision handling.
- [x] **No race/class gating needed** — only warrior and mage classes exist
   so far, both open to Orcs; races have no racial traits yet. Race→zone
   pairing is data-driven via `races[].startingLocation`.

## Valley gathering & quest batch (v0.29.0)

- [ ] **Invented gather pacing** — foreverwiki object pages publish no
   charges or respawn timers. Invented: Cactus Apple (object 171938) 3
   charges / 60 s respawn; Abandoned Training Weapon (object 673476) 6
   charges / 120 s respawn. Re-check against Forever object behavior when
   available.
- [ ] **Unique-object semantics invented** — Thazz'ril's Pick (object
   178087) is modeled as `charges: 1, respawnSec: 0` = never respawns;
   foreverwiki shows exactly 1 location for the object, which motivated
   the unique treatment, but the permanent-depletion mechanic itself
   (`Mechanics.gatherNode` leaves `readyAt: 0` when `respawnSec` is 0) is
   an invention. The UI guards it: gather clicks on a node whose quest
   items aren't wanted leave it untouched, so the one-time object can't
   be wasted before accepting quest 6394.
- [ ] **4402 ambiguous reward books skipped** — foreverwiki's Galgar's
   Cactus Apple Surprise reward list also shows Mining for Dummies
   (247840), Wild Harvest (247841), and Pelt Collecting for Beginners
   (247846) next to the 10 × Cactus Apple Surprise, with unclear
   all-or-pick-one semantics. The three books already exist in
   `northshire-abbey.json` as quest 91743's `itemChoices`, so they are
   skipped for 4402 (which grants only the 10 surprises).
- [ ] **Shared icon for the two cactus items** — foreverwiki serves icon
   133975 for both Cactus Apple (item 11583) and Cactus Apple Surprise
   (item 11584); both items use `assets/icons/133975.png` as published.
- [ ] **97279 rewards possibly incomplete** — foreverwiki notes Wayward
   Weapons' "reward list may be incomplete"; shipped with the verified
   170 XP + 100/100 rep, `money: 0` per the unknown-money convention.

## Sen'jin Village (v0.32.0)

- [ ] **805 prereq deviation** — Report to Sen'jin Village's real prereq
   chain runs through 794 (Burning Blade Medallion), which is
   unimplemented, so the quest is gated on `reqQuest: 792` (Vile
   Familiars) — the closest implemented ancestor (foreverwiki also lists
   "One of: Vile Familiars / Vile Familiars (part 2)" further up the
   chain). A player who did 1499 instead of 792 can still see the quest;
   revisit when 794 ships.
- [ ] **805 money unknown → 0** — foreverwiki publishes "Money unknown"
   for the quest; shipped `money: 0` per the unknown-money convention.
   XP (225) and rep (+50/+50) are verified.
- [ ] **Invented money brackets for two neutral mobs** — foreverwiki
   publishes no gold field for Pygmy Surf Crawler (3106) or Dire Mottled
   Boar (3099); both ship the conservative `[0, 2]` bracket used by the
   Valley's neutral Mottled Boar. The six hostile mobs use their
   published brackets (0c / 5–12c / 6–13c).
- [ ] **Mob loot is a curated subset, qty 1** — Valley policy applied:
   mining drops (malachite stays node-only via the Copper Vein), cloth
   (Linen Cloth, Canvas Scraps), skinning-only drops (Ruined Leather
   Scraps, Light Leather), pickpocket-only (Dry Salt Lick),
   "rate not yet measured" entries, and drops with no item-DB entry
   (Minor Healing Potion, Raw Slitherskin Mackerel) are all skipped.
   Every shipped drop is `min: 1, max: 1`.
- [ ] **818 glue grant/return** — foreverwiki's "You get Really Sticky
   Glue ×10" is modeled with `grantItems` on accept + matching
   `removeItems` on turn-in (the v0.29.0 Foreman's Blackjack pattern);
   `maxcount: 20` matches the item's published stack size. No sell price
   ships (quest items are not sellable, like the blackjack).
- [ ] **Shared icon files, as published** — foreverwiki serves icon
   133884 for Bug Eye (Valley), Intact Makrura Eye and Dry Scorpid Eye;
   134712 for Morning Glory Dew (Valley) and Really Sticky Glue; 133722
   for Broken Boar Tusk and the Valley's Splintered Tusk. All three
   files were verified on the item pages and ship as shared assets
   (133884/134712/133722 already existed from the Valley release).
- [ ] **Canvas Scraps skipped** — item 4870 is only used by the
   unimplemented quest "Carry Your Weight"; not shipped (the unused
   `assets/icons/132905.png` draft was deleted).
- [ ] **Mob HP/XP by formula** — foreverwiki mob pages publish no HP/XP;
   the Valley formulas apply: health `25 + 15 × maxLevel`, XP
   `15 × maxLevel`. Spawn counts come from the foreverwiki map data,
   counting points inside the village box (34.1, 48.9 – 78.2, 100) —
   mobs that roam outside the box are undercounted.
- [ ] **Source is the Durotar page** — foreverwiki has no Sen'jin
   Village page (`/w/Sen%27jin_Village/` 404, verified 2026-12-13); the
   data file's `source` points at `/w/Durotar/` like the Valley's.
- [ ] **Deferred Sen'jin backlog** — quests: 97223 Bloodtalon Matriarch
   (egg drop rate unknown), 96876 Ukor's Lost Pack (turn-in coords sit
   outside the zone box), 96873 A Pain in the Neck, 2161 A Peon's Burden,
   97225 Forgotten Loa Idols, 96821 Legging It, 808 Minshina's Skull,
   823 Report to Orgnil, 2936 The Spider God. (786 Thwarting Kolkar
   Aggression shipped in v0.33.0.) Also deferred: the remaining
   vendor/service NPCs not in the roster (Trayexir, Zansoa, K'waii,
   Hai'zan, Miao'zan), Tai'tasi's and Mishiki's actual services (vendor /
   herbalism training), and herb nodes (Earthroot, Peacebloom,
   Silverleaf, Ridgeshade Creeper pages already fetched).

## Sen'jin Village (v0.33.0)

- [ ] **786 money unknown → 0** — foreverwiki publishes "Money unknown"
   for Thwarting Kolkar Aggression; shipped `money: 0` per the
   unknown-money convention. XP (700) is Forever-measured; rep (+100/100)
   and the two reward items are verified.
- [ ] **Attack Plan placement is modeled, not published** — the three
   Attack Plan objects (3189 Valley of Trials, 3190 Sen'jin Village,
   3192 Orgrimmar) each have "Locations 1" on their foreverwiki object
   pages, but no coordinates are published ("Map image not available
   yet"). Object ids, the "Use it" role and the quest link are verified;
   their placement inside the Sen'jin zone file (narratively Kolkar Crag,
   west of the village, per the quest text) is our modeling choice.
- [ ] **Seasoned Fighter's Cloak ships without durability** — foreverwiki
   publishes no durability for item 4933 (the Heavy Cord Bracers page
   does: 16/16). The engine skips durability tracking for items without
   `dura`, so the cloak neither decays nor needs repairs.
- [ ] **Use-object mechanic scope** — v0.33.0 adds one-shot `useQuest`
   nodes with a Use button gated on an active `use:<objectId>` objective.
   Objects are destroyed permanently (charges 1, respawnSec 0). No
   "use object" quest *start* exists yet (relevant to 96876 below), and
   no respawning/interactive objects beyond these three ship.
- [ ] **97223 Bloodtalon Matriarch — still blocked on drop rates** — the
   Matriarch (NPC 268530, level 9, hostile) has exactly one spawn point
   at (68.8, 71.8), inside the Sen'jin zone box. But foreverwiki lists
   all 22 of its drops — including the quest's Bloodtalon Matriarch Eggs
   (item 277128, unique quest item, "Rate not yet measured") — as
   "Rate not yet measured", so the curated-loot policy skips them all.
   Revisit if/when the rates are measured.
- [ ] **96876 Ukor's Lost Pack — two blockers** — the pack (item 275722)
   is a "Quest drop" from Ukorsbane with unknown quantity/rarity
   ("Rate not yet measured"), and starting the quest requires *using the
   item* ("Using it begins the quest"), a mechanic the engine does not
   have yet (only object-use exists, as of v0.33.0). Ukorsbane's spawn
   location was not fetched. Deferred on both counts.

## Mage (v0.11.0)

- [x] **Spell tuition prices — verified & applied** — DONE in v0.14.1.
  Wowhead blocks scraping, but third-party Forever trainer tables
  (pewpewshop.chatium.ai, published 2026-11-12, sourced from Wowhead
  Forever trainer data) list every rank's cost. Mage (Maginor Dumas,
  Stormwind): Frostbolt R1 1s @ Lv 4, Fire Blast R1 1s @ Lv 6, Arcane
  Missiles R1 2s @ Lv 8, Frost Nova R1 4s @ Lv 10 → frostbolt 50→100,
  frost-nova 300→400 (fire-blast/arcane-missiles already matched). Warrior
  (Wu Shen, Stormwind): Battle Shout R1 10c @ Lv 1, Charge R1 1s @ Lv 4,
  Rend R1 1s @ Lv 4, Thunder Clap R1 1s @ Lv 6, Hamstring R1 2s @ Lv 8,
  Demoralizing Shout R1 15s @ Lv 14 → applied likewise (see § Warrior
  tuition below). All reqLevels already matched the real trainer levels.
  Fireball / Frost Armor / Heroic Strike stay free starting skills.
- [x] **Khelden Bremen repurposed as `<Mage Trainer>`** — RESOLVED in
  v0.14.1: the repurposing accidentally matched reality. Khelden Bremen
  (wowhead npc 198) is a real `<Mage Trainer>` in Northshire Abbey (Library
  Wing, upper floor; Lv 5, trains abilities through ~Lv 6 — warcraft.wiki.gg
  / allthings.how), and Llane Beshere is the real Northshire warrior
  trainer. Kept deviation: in the real game higher mage ranks come from the
  Stormwind city trainer (Maginor Dumas); this prototype sells all four paid
  spells at the abbey because Stormwind is not a location.
- [ ] **Mana pool & regen constants invented** — pool `100 + 10×(level−1)`
  and OOC regen `max(1, 1% of max mana)`/s mirror the HP model
  (`CONFIG.baseMana` / `manaPerLevel` / `manaRegenPctPerSec` /
  `manaRegenMinPerTick`); Wowhead Forever documents none of these. Verify.
- [ ] **No in-combat mana regen; full mana at fight start and on level-up** —
  design decisions (resource management is the mage's tension; the class
  blurb leans into it). Verify against the real game.
- [ ] **Spells roll fixed damage ranges, no weapon scaling** — the ranges come
  from the Forever-tuned spellbook pages
  (wowhead.com/forever/changes/spellbook/mage/…), but casts ignore weapon /
  spell power entirely (mages auto-attack with the shared `weapon` slot and
  deal base damage even unarmed). No spell-power system yet. Verify the real
  scaling model.
- [x] **Mage rank 2 spells** — DONE in v0.18.0: all six rank-2 skills added
  to Khelden Bremen's shop (`fireball-r2`, `frostbolt-r2`, `frost-armor-r2`,
  `fire-blast-r2`, `arcane-missiles-r2`, `frost-nova-r2`). Levels, mana
  costs, and tuition prices verified against the outof.games "Mage Spells by
  Level in WoW Forever" guide (Fireball R2 1s @Lv6, Frostbolt R2 2s @Lv8,
  Frost Armor R2 4s @Lv10, Fire Blast R2 9s @Lv14, Arcane Missiles R2 15s
  @Lv16, Frost Nova R2 50s @Lv26); damage ranges from the Wowhead Forever
  spellbook change cards. Learning a rank 2 retires its rank 1 via the new
  `replaces` field (trainer shows "✓ Replaced by …"); Frost Armor R2 adds a
  chilling proc (`frostSlowChance`/`frostSlowPct`, rolled on mob hits,
  reuses the slow debuff). Remaining: Conjure Water / Conjure Food rituals
  not implemented; drinks are **mages-only** (`useDrink` refuses other
  classes — Classic may allow any class to drink mana items; verify); all
  spells are taught at the abbey regardless of level-content zones (higher-
  level spell teachers come with later zones); the full 54-spell Forever
  spellbook is far from exhausted (ranks 3+, Polymorph, blink, etc.).

## Warrior tuition (v0.14.1)

- [x] **Sunder Armor kept at its invented price** — ACCEPTED AS-IS. The
  Forever warrior trainer (Wu Shen, Stormwind — pewpewshop.chatium.ai) never
  sells Sunder Armor rank 1: its first rank is rank 2 at Lv 22 for 60s
  (ranks 3–5 at 34/46/58 for 1g 60s / 3g 60s / 6g). The prototype keeps one
  "Sunder Armor" skill at Lv 10 for 100c (invented) — removing it would gut
  early warrior damage, so this is a deliberate simplification.
- [ ] **Early-game money may need a boost** — v0.14.1 applied the real
  Forever tuition prices (Demoralizing Shout alone is now 15s), but the only
  implemented money-paying quests (both Northshire, Lv 1–2) pay 42c total
  and mobs drop 0–17c (foreverwiki-verified brackets, v0.17.0); the real
  game backfills trainer gold with dungeons
  and longer quest chains. If playtesting feels too grindy: implement quest
  91772's 55c reward, add sell-to-vendor income for loot, or raise
  `CONFIG.mobMoneyMult` (v0.15.0 added `mobMoneyMult`/`mobXpMult`/`questXpMult`
  knobs, all `1` = Forever). Skills stay optional, so progression is not
  blocked either way.

## Recovery & food (v0.10.0)

- [ ] **Passive regen rate = 1% max HP/s (min 1)** — invented for pacing;
  Wowhead Forever documents no out-of-combat regen rate. Verify.
- [x] **Food/drink effect values — verbatim from WoW *Classic* tooltips**
  (wowhead.com/classic item pages), because Wowhead Forever does not document
  eating effects at all: Tough Hunk of Bread (4540) and Shiny Red Apple (4536)
  "Restores 61 health over 18 sec" → `{hp: 61, sec: 18}`; Dalaran Sharp (414)
  "Restores 244 health over 21 sec" → `{hp: 244, sec: 21}`; Ice Cold Milk
  (1179) "Restores 437 mana over 21 sec" → `{mana: 437, sec: 21}`;
  Refreshing Spring Water (159) "Restores 151 mana over 18 sec" →
  `{mana: 151, sec: 18}`. Verify whether Forever reuses Classic values.
- [ ] **Forever-side drink hints not used** — the Forever milk page hints
  `manargn: 130` and spring water `53` (regen-while-drinking amounts?), plus
  a 1000 ms cooldown; ignored in favor of the Classic heal-over-time model
  (which is what landed in v0.11.0 — `Mechanics.useDrink`). Still unused;
  revisit if Forever's drink model turns out to differ.
- [x] **Tough Wolf Meat (750) skipped** — RESOLVED with the v0.11.1
  quest-item fixes: it stays a non-edible quest item (only drops while Q33
  is active, exactly 8 can land, consumed on turn-in). Edible in real WoW,
  but letting players eat quest items would break Q33, so the `use` effect
  stays out.

## Mining (v0.6.0)

- [x] **Node respawn time = 120s** — RESOLVED AS UNVERIFIABLE: keep. Searched
  foreverwiki, foreverdb, an lfcarry leveling guide, and warcraft.wiki.gg's
  "Forever mining techniques" page — no node respawn timer is published
  anywhere. 120s stays as a pacing design choice (cf. the mob-population
  note in § Player feedback — mobs reuse the same 120s).
- [x] **Node charges = 3 swings per node** — RESOLVED AS UNVERIFIABLE: keep.
  Same exhaustive search; no published charge model. 3 swings per node (each
  = one "Mine" click) stays as a pacing design choice.
- [x] **Mining skill cap = 15** — RESOLVED: all three profession books state
  verbatim "Cannot raise [Mining] skill over 15" (Wowhead Forever item pages),
  confirming the prototype cap.
- [x] **Kelsey Fargo teaching cost = Free** — RESOLVED AS FREE: foreverwiki's
  Kelsey Fargo page lists no trainer fee at all (unlike Wowhead's undocumented
  "(??)"), so free is the foreverwiki-consistent default. Keep.
- [x] **Gem sell prices** — RESOLVED via embedded `sellprice` JSON (copper):
  Malachite 15c, Shadowgem 250c (2s 50c), Tigerseye 100c (1s).
- [x] **Rough Stone count 1–2 / Copper Ore count 1** — RESOLVED via row HTML:
  Rough Stone row has a `wh-icon-text` "1-2" badge on the Copper Vein page;
  Copper Ore has none (= always 1). Poor Copper Vein shows no badges (= 1).
- [x] **Quality colors** — RESOLVED: Copper Ore/Rough Stone q1 (white),
  Pyrite/Malachite/Shadowgem/Tigerseye q2 (green). "Scarce" on Pyrite is a
  label; its quality class is q2.
- [x] **Poor Copper Vein skill requirement** — FIXED to 1 (v0.17.0): two
  Forever mining guides state Poor Copper Vein requires skill 1 (node colors
  1/25/50/100 model); the old data said 0 from a "No minimum" guide. Data
  updated `skillReq` 0 → 1; both copper veins now require skill 1.
- [x] **Kelsey Fargo wares** — DONE in v0.24.0: his foreverwiki Store table
  (Mining Pick 10c, Blacksmith Hammer 18c, Apprentice's Mining Pack 25c —
  corroborated earlier by GameMaps/WCLBox) is now his `shop` array as legacy
  strings at the global item costs (all three match verbatim). The hammer is
  defined in Goldshire and referenced cross-zone, like the Valley weapons
  vendors. Overlap with Danil (pick + pack) is faithful to Forever, where
  both are vendors. He keeps his Mining trainer panel and quest 91745.
- [ ] **Quest 91752 "The Big Picture"** — RESOLVED contents (Wowhead, still
  out of scope): elite Lv 3, Kelsey Fargo → Marshal McBride; kill Shinyfinder
  Narf (head kobold, back of the mine) for a Sack of "Picture" Books;
  320 XP + 100 Stormwind rep. The mine is in Northshire Valley (not in the
  prototype), so it stays unimplemented.
- [x] **Quest 91745 "Mining Consultant" turnIn** — Wowhead shows Kelsey Fargo
  (247226) ENDS it; data previously said Brother Paxton (951). Fixed to 247226.
  Corroborated in v0.24.0 by foreverwiki's Mining Consultant quest page
  ("Turn it in to Kelsey Fargo"; its NPC-page "Ends" table misleadingly
  names Paxton, the *starter*).
- [x] **Quest 91745 XP discrepancy** — RESOLVED in v0.26.0: foreverwiki's
  quest page lists **25 XP** "Measured in Forever" (read from the Forever
  client), data had 30 XP (Wowhead, v0.6.1). foreverwiki is the preferred
  source and spot-checks confirmed the other Wowhead-sourced Abbey XP values
  (A Threat Within 40, Rascally Rodents 170) match foreverwiki exactly, so
  91745 was the lone outlier — changed to **25 XP**.
- [x] **Quest 91745 "Mining Consultant" implemented (v0.6.1)** — real values
  from the Wowhead Forever quest page: Lv 3 (req 1), talk objective → Kelsey
  Fargo, 30 XP + 10 Stormwind rep. **Location deviation:** Wowhead text says
  "Talk to Kelsey Fargo outside the Echo Ridge Mine in Northshire Valley",
  but the prototype only has Northshire Abbey, where Kelsey Fargo stands —
  the talk objective completes there instead. In-game summary adjusted
  accordingly (not verbatim).
- [ ] **Copper Vein skill requirement = 1** (Poor Copper Vein = 0, see above)
  — sourced from a third-party Forever mining guide (node colors 1/25/50/100),
  not from Wowhead itself. Likely correct; verify.
- [x] Loot chances — real (Copper Vein: Copper Ore 96%, Rough Stone 43%,
  Pyrite 3%, Malachite/Shadowgem/Tigerseye 1.1% each; Poor Copper Vein:
  Copper Ore 96%, Rough Stone 92%). From wowhead.com/forever object pages.
- [x] Ore/gem sell prices for Copper Ore (5c), Rough Stone (2c), Pyrite (1c)
  — real, from item pages.

## Valley mining (v0.22.0)

- [x] **Valley Copper Vein loot table** — foreverwiki's object 1731 table
  (Copper Ore 1 always; Rough Stone 44% 1–2; Malachite/Tigerseye/Shadowgem
  1% each). Caveat: foreverwiki labels these rows "Classic data" and notes
  "Some numbers here are original Classic (1.12) values … nobody has
  measured them in Forever yet". This differs from the Abbey's `copper-vein`
  entry (v0.6.0), which is Wowhead-sourced (Copper 96%, Rough Stone 43%,
  Pyrite 3%, gems 1.1% each — see the Mining section above). Both are kept
  as-sourced: the Valley follows the foreverwiki-first rule, and the Abbey
  table stays until a measured Forever source is found.
- [ ] **Pyrite & Blood Shard skipped in the Valley table** — foreverwiki
  lists both as "Rate not yet measured". Add when measured. (Blood Shard
  also has no item definition anywhere yet; Pyrite's definition exists from
  the Abbey table.)
- [x] **Valley node key = `valley-copper-vein`** (distinct from the Abbey's
  `copper-vein`) — `nodeByKey` resolves the first match, so reusing the key
  would make Valley swings roll the Abbey's Wowhead-sourced table and share
  depletion state across zones. Distinct key = foreverwiki table +
  independent per-zone state. Both entries carry wowheadId 1731 (same
  foreverwiki object); nodes have no uniqueness validation.
- [x] **Valley node skillReq = 0** (design decision) — foreverwiki's object
  page publishes no skill value (its "Skill needed to gather" row is an
  empty source legend; the "Mining 1" claim in the Mining section above is
  an unverified third-party guide). A skill-0 entry point is required in
  the Valley: mining skill only rises via node depletion (+1) or the
  *Mining for Dummies* book (+2, quest 91743 — Abbey-only, unreachable for
  Orcs since the Valley is a dead-end start zone). Note: since v0.17.0 the
  Abbey's two veins are both skillReq 1, so Abbey mining is book-gated —
  playable (Rascally Rodents is implemented) but a rougher entry than
  v0.6.0's Poor Copper Vein (skillReq 0). The Valley vein keeps the v0.6.0
  entry-point behavior.
- [ ] **Node has no coordinates** — foreverwiki's Durotar wikimap lists 48
  Copper Vein spawn points, but the node schema carries no positions; the
  Valley vein is one abstract entry in the Ore Deposits list.
- [x] **Norzsh sells mining tools** — foreverwiki lists Norzsh (267328) as
  Vendor+Trainer with Mining Pick 10c, Blacksmith Hammer 18c, Apprentice's
  Mining Pack 25c (all single-unit prices — no pack pricing, so the shop
  schema fits). The item definitions already existed globally (pick + pack
  in Abbey, hammer in Goldshire); cross-file shop references follow the
  Goldshire↔Abbey water precedent. This makes the pick obtainable
  in-Valley for orc characters (10c of mob/quest money). Duokna/Zlagk
   wares shipped in v0.23.0 with pack pricing (Valley section above).
- [x] **Mining profession desc generalized** — "around Northshire" removed
  (deposits now exist in two zones).

## Profession books (v0.7.0)

- [x] **Book effects** — RESOLVED via Wowhead Forever item pages. All three
  read: "Use: Increases your [Mining/Herbalism/Skinning] skill by 2. Cannot
  raise [Mining/Herbalism/Skinning] skill over 15. You will learn [Mining/
  Herbalism/Skinning] if it is not already trained and you do not already know
  two other professions." Implemented as `Mechanics.useProfessionBook`
  (consume → teach if untrained → +2, cap 15).
- [ ] **Learn-then-gain interpretation** — when untrained, the book teaches
  the profession at 0 and then applies +2 (Mining = 2). The exact real-game
  order/interaction is undocumented; verify.
- [ ] **"Two other professions" gate** — the real tooltip refuses to teach if
  the player already knows two professions. Unreachable in the prototype
  (only Mining exists in the data), so not implemented.
- [ ] **Skinning/Herbalism books** — `use` effects are recorded in the data
  (real tooltip values), but those professions are not implemented; the
  inventory shows a disabled [Use] with an explanatory tooltip.

## Goldshire (v0.8.0)

- [x] **Mob loot tables** — RESOLVED via foreverwiki NPC drop tables
  (v0.17.0), applied to ALL 13 mobs (the five Goldshire ones and the eight
  Northshire ones). Policy: the game keeps **curated subsets** of the real
  tables — every foreverwiki drop that exists in the item DB got its measured
  rate (e.g. Thug's Melted Candle removed — no candle in the real table;
  Rogue Wizard's Stolen Books removed — only Worker/Laborer/Vermin drop it;
  Timber Wolf Meat 50% → 80%; Garrick's Head stays 100% "Always"; Shiny Red
  Apple added to the three kobold mobs that really drop it). Drops absent
  from the DB were **skipped, not invented**: Red/Blue Burlap & Red Linen
  Bandanas, Darnassian Bleu (≠ the `bleach` trade good), Linen Cloth (≠
  `coarse-thread`), Minor Healing Potion, Large/Magic Candle, Gold Dust,
  Westfall Deed, Defias Script, Small Wooden Hammer, Kobold Mining Shovel,
  Small Pumpkin, wolf/spider parts (Ruined Pelt, Chipped Claw, Broken Fang,
  Snapped Limb, Small Leg, Webbing), Bread (pickpocket-only, no mechanic).
  Stolen-Books rate stays 0.45 for its three real droppers (rate unmeasured
  on foreverwiki). Pyrite removed from the Geomancer table (not a real drop;
  it remains a Copper Vein node drop).
- [x] **Mob money brackets** — RESOLVED via foreverwiki gold ranges
  (v0.17.0): e.g. Vermin 1–4c, Worker 1–7c, Laborer 2–8c, Miner 5–12c,
  Tunneler 4–10c, Geomancer 6–13c, Cutpurse 5–12c, Bandit 8–15c, Rogue
  Wizard 10–17c; Garrick Padfoot's old 10–25c bracket was way off (real:
  3–9c). Timber Wolf has no foreverwiki gold field — its flat 3c comes from
  Wowhead Classic "Worth: 3". Forest Spider really drops 0 copper (bracket
  [0,0]; the UI already guards `money > 0`).
- [x] **Mob XP = 15 × maxLevel convention** — RESOLVED AS UNVERIFIABLE: keep.
  foreverwiki and Wowhead Classic NPC pages list no XP field (Classic XP is
  formula-based); wowdb.com returns 403. The `15 × maxLevel` convention stays
  for all 13 mobs (unchanged by v0.17.0).
- [ ] **Vendor inventories are curated, not verbatim** — design decision: each
  Goldshire vendor sells only the complement of Northshire's wares (Farley:
  drinks/food; Tharynn: trade supplies + tools; Nordun: ranged weapons +
  ammo). Real vendors carry much broader inventories. Several Goldshire
  vendors (151, 3935, 3937, 844, 465, 6374, 14860) were skipped entirely —
  their inventories were not captured (844 and 3937 returned 403).
- [ ] **Quivers / shot pouches skipped** — Nordun also sells quivers and shot
  pouches; `EQUIP_SLOTS` has no quiver slot, so they were left out. Ammo
  (Sharp Arrow / Heavy Shot, reqLevel 10) is flavor goods with dmg stats —
  not consumed in combat (reqLevel isn't enforced on buy, only on equip, so
  the Lv 10 ammo is harmless flavor).
- [ ] **Bows / blunderbusses use the `weapon` slot** — no ranged slot exists
  in `EQUIP_SLOTS`; ranged weapons equip like melee ones.
- [ ] **Fishing Pole dura skipped** — its `jsonequip` carries `dura: 16`, but
  goods-type weapons (Mining Pick precedent) have no durability in the
  prototype; dropped it.
- [ ] **Quest 91772 "Shhh! We're Hunting Kobolds" is data-only** — the real
  objective "Followed Kobold Tracks (6)" is a click-to-follow-tracks mechanic
  the engine doesn't support. Placeholder values: Lv 4 (req 1), Tordrin
  Sternblade → Marshal Dughan, 360 XP + 55 money (**money unit unconfirmed —
  assumed copper**; Wowhead shows a bare "55"). The Wowhead quest blob also
  carries `reqclass`/`reqrace` restrictions (Dwarf/Gnome/Night Elf) that the
  prototype can't enforce.
- [x] **Quest reputation** — DONE in v0.16.0: turn-in awards each quest's
  `reputation` map (Q54 `{stormwind: 50}` etc.) to `player.reputation`,
  per character; backfilled by `migrate()` (no SAVE_VERSION bump). Log
  line per faction + a Reputation section in the quest log. Standing has
  no effects yet (no rep-gated vendors in the prototype).
- [ ] **Rares skipped** — Elwynn/Goldshire rares (Thuros Lightfingers 61,
  Morgaine the Sly 99, Teremus the Devourer 7846, Wandering Swordsman 203079)
  are not in the roster; the prototype has no elite/rare flag.
- [ ] **Other-class trainers skipped** — Goldshire has trainers for classes
  beyond warrior; none are trainable there (there is no mage trainer in
  Goldshire — the mage trainer is Khelden Bremen at the abbey). Trainable
  today: warrior (Llane Beshere + Lyria Du Lac) and mage (Khelden Bremen).
  (Tordrin Sternblade 248415 stays a questgiver, per his Northshire
  implementation.)
- [ ] **Spirit Healer 6491 excluded from Goldshire** — wowheadId already used
  by the Northshire spirit healer; flat lookups would be ambiguous. Revisit
  if per-location spirit healers matter.
- [ ] **Travel is free and unlimited** — design decision; the real game gates
  travel (flight paths, etc.). The Goldshire → Northshire Valley exit stays
  locked (no data yet).
- [x] **Rest is Northshire-abbey-only** — OBSOLETE: the Rest button was
  removed entirely in v0.10.0 in favor of passive OOC regen + food (§ Recovery
  & food below); recovery works in every location.
- [ ] **Goldshire picture is a generic zone screenshot** — `assets/
  elwynn-forest.jpg` is Wowhead screenshot 1307575 (Elwynn Forest zone), not
  a Goldshire-specific shot. Replace with a real Goldshire picture later.

## Known scope exclusions (decided, not bugs)

- Rockslicer (item 872) throwing axe: ignored (out of scope).
- Three locations: Northshire Abbey + Goldshire + Valley of Trials. Northshire
  Valley stays a locked exit (no data). Elwynn nodes: Copper Vein + Poor
  Copper Vein (abbey) and Copper Vein (Goldshire) only; Valley of Trials has
  a single Copper Vein node (v0.22.0).
- Quest 91752 "The Big Picture": contents known (see above) but the kobold
  mine is in Northshire Valley — out of prototype scope.