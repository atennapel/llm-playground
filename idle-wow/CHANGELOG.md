# Changelog

All notable changes to **Idle WoW** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

The version shown in the game footer comes from `js/version.js` — bump it
together with a new entry here.

## [Unreleased]

## [0.33.0] - 2026-12-13

### Added

- **New quest mechanic: use-object objectives** — quest objects can now
  carry a `useQuest` link and show a **Use** button in the Resources
  list. Using one advances the matching `use:<objectId>` objective of the
  active quest; the object is destroyed for good (one charge, no
  respawn). Without an active quest wanting it, the object is left
  untouched. New `GameData.nodeByWowheadId()` lookup powers the objective
  display ("Destroy 1 × Attack Plan: …").
- **Thwarting Kolkar Aggression** (786) playable in Sen'jin Village —
  Lar Prowltusk (now implemented) asks for the destruction of the three
  **Attack Plans** hidden in Kolkar Crag: Valley of Trials (object
  3189), Sen'jin Village (3190) and Orgrimmar (3192), each a one-shot
  quest object per foreverwiki. Reward: 700 XP (Forever-measured),
  +100 Orgrimmar / +100 Darkspear rep, and a choice of two cloth rewards;
  money unknown → 0 (convention, `docs/TODO.md`).
- **Two new reward items** with real foreverwiki icons — **Seasoned
  Fighter's Cloak** (4933, Back, 8 armor, sells 48c; foreverwiki publishes
  no durability, so it ships without one) and **Heavy Cord Bracers**
  (6062, Wrist, 8 armor, durability 16, sells 28c). Both bind-on-pickup
  quest rewards, verified on their item pages.

## [0.32.0] - 2026-12-13

### Added

- **Sen'jin Village shipped** (Durotar) — the Darkspear coastal village is
   the fourth zone and the first beyond the Valley: a cropped foreverwiki
   zone map, **11 NPCs** (Master Gadrin, Master Vornal and Vel'rin Fang
   implemented as quest contacts; the raptor-riding trainer, enchanter,
   herbalist and trade supplies vendor plus the village watcher are
   listed but not yet functional), **8 mobs** (Dire Mottled Boar, Makrura
   Clacker, Pygmy Surf Crawler, Kolkar Drudge, Kolkar Outrunner, Durotar
   Tiger, Bloodtalon Taillasher, Clattering Scorpid) with foreverwiki drop
   tables under the Valley's curated-loot policy, and a **Copper Vein**
   node sharing the Valley's ore table. The Valley of Trials exit is now
   unlocked both ways.
- **Three quests playable** — **Report to Sen'jin Village** (805, Valley
   skeleton filled in): talk to Master Gadrin, 225 XP (Forever-measured)
   + 50/50 rep; its real prereq (794, unimplemented) is approximated by
   792 — deviation recorded in `docs/TODO.md`, money unknown → 0.
   **Practical Prey** (817): 4 × Durotar Tiger Fur from the Durotar
   Tigers, 700 XP + 2s 25c, +100/100 rep. **A Solvent Spirit** (818):
   4 × Intact Makrura Eye + 8 × Crawler Mucus, 630 XP + 1s 75c, +100/100
   rep — and its accept-item flow now runs on the v0.29.0 blackjack
   pattern: Master Vornal hands over **10 × Really Sticky Glue** on accept
   (`grantItems`) and the glue is returned on turn-in (`removeItems`).
- **14 new items** with real foreverwiki icons — 3 quest drops, the glue,
   and 10 junk/goods (Scorpid Stinger, Dry Scorpid Eye, Stone Arrowhead,
   Broken Bloodstained Bow, Discolored Fang, Small Leather Collar, Dry
   Hardened Barnacle, Clean Fishbones, Broken/Chipped Boar Tusks). Three
   icon files are shared across items exactly as foreverwiki serves them
   (133884: Bug Eye / Intact Makrura Eye / Dry Scorpid Eye; 134712:
   Morning Glory Dew / Really Sticky Glue; 133722: Broken Boar Tusk /
   Valley's Splintered Tusk) — all verified. Loot caveats, the
   invented money brackets for the two neutral mobs, and the deferred
   Sen'jin quest/vendor/herb backlog are recorded in `docs/TODO.md`.

## [0.31.0] - 2026-12-13

### Added

- **Race icons on the character creation screen** — race picker cards now
   show the real race portraits in front of the race name. Foreverwiki
   carries no race pages (verified 2026-12-13) and Wowhead scraping is
   blocked, so the source is **warcraft.wiki.gg**: the retail
   character-creation race-select icons `Ui-charactercreate-races
   <race>-male.png` (64×64 PNG), pulled via the wiki's file API and stored
   as `assets/icons/raceicon_<race>.png` — the first non-item icon assets
   in the repo. Sourcing details in `docs/TODO.md`.

## [0.30.0] - 2026-12-13

### Added

- **Welcome! (Horde, Durotar) shipped** (quest 5843; skeletons 6 → 5) —
   a new **quest-voucher mechanic**: quest items can carry
   `use: { quest: <id> }`; the pack now shows those a **Use** button (other
   quest items stay read-only) that accepts the quest. The voucher itself
   is the collect objective — it is *not* consumed on use, collect progress
   is seeded from what the player already carries (so the quest is ready
   immediately), and handing it in at turn-in consumes it, exactly like the
   Classic objective "bring the voucher to Magga". Reward: choose one of
   three companion gifts — **Diablo Stone** (item 13584), **Panda Collar**
   (13583), **Zergling Leash** (13582) — foreverwiki-verified rare items
   with their real icons. **Magga** (NPC 11943) is implemented; her panel
   picks up the active turn-in automatically.
- **Race starting items** — the race schema gained `startingItems`:
   every newly created Orc begins with a **Valley of Trials Gift Voucher**
   (item 14649) in their pack. Retail source is the Collector's Edition
   promo ("no way to get this item is known yet" on foreverwiki), so the
   creation grant is an invention — tracked in `docs/TODO.md`, along with
   the quest's unknown XP/money (→ 0) and the companion items being inert
   trophies (no pet system in the prototype).

## [0.29.0] - 2026-12-13

### Added

- **Gathering: quest objects in the Valley of Trials** — the Ore Deposits
  panel is now a **Resources** panel that also lists ungated gathering
  nodes (`gather: true`, new `Mechanics.gatherNode`): same charges /
  respawn / persistence machinery as mining, but no profession, tool, or
  skill requirement and no skill gain. Three foreverwiki objects shipped:
  **Cactus Apple** (object 171938 — 3 charges, 60 s respawn),
  **Thazz'ril's Pick** (object 178087 — *unique*: 1 charge, `respawnSec:
  0` means it never comes back once taken), and **Abandoned Training
  Weapon** (object 673476 — 6 charges, 120 s respawn). Objects only yield
  what an active quest wants — with nothing wanted, a gather click leaves
  the object untouched, so the unique pick can't be wasted before quest
  6394. Charge/respawn pacing is invented (foreverwiki publishes none) —
  tracked in `docs/TODO.md`.
- **Four deferred Valley quests shipped** (skeletons 10 → 6):
  - **Galgar's Cactus Apple Surprise** (4402) — collect 10 × Cactus Apple
    from the cacti; rewards 380 XP, 50c, 200/200 rep, and 10 × **Cactus
    Apple Surprise** (new food item: 17 hp over 18 s, matching Tough
    Jerky; the well-fed buff is not modeled, per the Tough Jerky
    precedent). Galgar flips to an implemented quest giver.
  - **Lazy Peons** (5441) — slay 5 Lazy Peons; the **Foreman's Blackjack**
    is handed over on accept and returned on turn-in (new quest
    `grantItems`/`removeItems` fields). 445 XP, 150/150 rep; foreverwiki
    lists no money.
  - **Thazz'ril's Pick** (6394) — recover the unique pick object
    (prereq: Lazy Peons); 445 XP, 1s 50c, 150/150 rep. Foreman Thazz'ril
    flips to an implemented quest giver.
  - **Wayward Weapons** (97279) — collect 6 Abandoned Training Weapons
    and bring them to Kzan Thornslash in the Den; 170 XP, 100/100 rep.
    Foreverwiki notes the reward list may be incomplete.
- **Quest reward plumbing** — quests now support `rewardItems` (fixed
  grants on turn-in, e.g. the 10 surprises), `grantItems` (handed over on
  accept, e.g. the blackjack), and `removeItems` (taken back on turn-in).
  Spec §5.13/§6.3/§6.6 updated.
- **Five new items** with foreverwiki-verified stats and icons: Cactus
  Apple (11583), Cactus Apple Surprise (11584), Thazz'ril's Pick (16332),
  Abandoned Training Weapon (277653), Foreman's Blackjack (16114). Note:
  foreverwiki serves the same icon (133975) for both cactus items.

### Changed

- Valley quest counts: 31 quests = **25 implemented + 6 skeletons**; 55
  valley items; 4 valley nodes. The 4402 wiki reward list also shows the
  three profession books (247840/247841/247846 — already quest 91743's
  choices in Northshire) with unclear all-or-pick-one semantics; skipped
  and recorded in `docs/TODO.md`.
- New test suite `test_v029_gathering.js` (92 checks): gather mechanics
  (ungated loop, depletion, respawn, unique-node permanence), the four
  quests' data, item schema/icons, giver flag flips, and UI wiring.
  Existing suites re-anchored (valley counts, quest splits, version).

## [0.28.0] - 2026-12-13

### Changed

- **Unified `implemented` flag semantics across zone files** (data hygiene,
  no player-visible change) — an NPC's flag is now `true` exactly when it
  has ≥1 interaction that works: a quest it offers or turns in that is
  itself `implemented` (ids resolve cross-zone, e.g. Goldshire's Marshal
  Dughan and quest 54), class/profession training with real skill data, a
  `shop`, or `repairs`. Six Northshire Abbey flips: Khelden Bremen and
  Llane Beshere `false` → `true` (mage/warrior trainers with full skill
  sets, matching spec §4.1 and the Valley's Frang/Mai'ah); Priestess
  Anetta, Drusilla La Salle, Milly Osworth, and Tordrin Sternblade
  `true` → `false` (every quest in their questIds is a skeleton — same
  treatment as the Valley's Galgar/Foreman Thazz'ril/Canaga Earthcaller;
  flip back when their quests ship). The four Abbey "Trainers" with no
  trainsClass/trainsProfession data, Dane Winslow (vendor with no shop),
  and the Spirit Healer stay `false`. NPC flags are documentation only —
  the engine reads quest flags (`q.implemented`), so nothing behaves
  differently. Verified: all three zone files now pass a violation-free
  audit against the rule, all test suites green.
- **Spec clarified** — §6.1's `implemented` comment states the unified rule
  and that quest flags are the engine-enforced ones; §4.1's quest-giver
  list notes which Abbey givers are `false` and why.
- **TODO.md hygiene** — the icon-blocker finding is recorded (foreverwiki
  carries no creature/NPC/object portraits, verified 2026-12-13; the item
  `assets/icons/<id>.png` convention does not apply, Wowhead is blocked
  from scraping) and three stale cross-references fixed (Valley vendor
  wares shipped in v0.22.0/v0.23.0/v0.27.0, not "deferred"; Valley has a
  Copper Vein node since v0.22.0).

## [0.27.0] - 2026-12-13

### Added

- **Huklah & Rarc wares (Valley of Trials)** — the two repairers now also
  sell armor, straight from their foreverwiki Store tables (every Store
  price matches the item page's vendor price): **Huklah** (Cloth & Leather
  Armor Merchant) 12 pieces — Dirty Leather Vest/Pants/Boots/Gloves/Belt/
  Bracers and Tattered Cloth Vest/Pants/Boots/Gloves/Belt/Bracers (23c–62c);
  **Rarc** (Armorer & Shieldcrafter) 8 pieces — Rusted Chain
  Vest/Belt/Leggings/Boots/Bracers/Gloves plus Large Wooden Shield (82c) and
  Dented Buckler (34c). 20 new item definitions with foreverwiki-verified
  armor, durability, sell prices, required levels, and icons (17 new icon
  files; 132539/134583 were already present, shared with Soft Wool Boots /
  Battleworn Chain Leggings). Rarc's dialogue now says "Mail" where it said
  "Plates" (he never sold plate). Caveats: Rarc's buckler is foreverwiki's
  "Dented Buckler (item level 3)" (item id 17183), distinct from the id-1166
  Dented Buckler that is not in the DB; shield `block` values stay
  unmodeled, consistent with the Abbey's Small Shield.

## [0.26.0] - 2026-12-13

### Changed

- **Quest 91745 "Mining Consultant" XP: 30 → 25** — foreverwiki's quest page
  lists 25 XP "Measured in Forever" (read from the Forever client) while the
  data carried 30 XP from Wowhead. foreverwiki is the preferred source, and
  spot-checks showed the other Wowhead-sourced Abbey XP values (A Threat
  Within 40, Rascally Rodents 170) match foreverwiki exactly — 91745 was the
  lone outlier. Quest turn-in (Kelsey Fargo), level, and rewards unchanged.

## [0.25.0] - 2026-12-13

### Changed

- **Faction display names** — `factionName()` now checks a `FACTION_NAMES`
  override map before capitalizing the data key, so the Durotar tribe's
  reputation shows as **"Darkspear Trolls"** (foreverwiki's faction-page
  name) instead of "Darkspear" in the quest log and turn-in messages.
  `orgrimmar` and `stormwind` capitalize correctly and need no entry.

## [0.24.0] - 2026-12-13

### Added

- **Kelsey Fargo now sells mining supplies** — his foreverwiki Store table
  (Services: Vendor, Trainer, Quests) is implemented as a shop: Mining Pick
  10c, Blacksmith Hammer 18c, Apprentice's Mining Pack 25c, all at the
  global item costs. The Blacksmith Hammer is defined in Goldshire and
  referenced cross-zone (same pattern as the Valley weapons vendors), so no
  new item data was needed. His Mining trainer panel and quest 91745
  ("Mining Consultant", turn-in to Kelsey — corroborated by foreverwiki's
  quest page) are unchanged; the pick/pack overlap with Brother Danil is
  faithful to Forever, where both NPCs are vendors.

## [0.23.0] - 2026-12-13

### Added

- **Valley vendor wares** — three more Valley vendors now sell goods, all
  prices and items verbatim from foreverwiki:
  - **Duokna** (general goods): Rough Arrow and Light Shot "10c for 200"
    packs, Tough Hunk of Bread and Refreshing Spring Water "25c for 5",
    Crude Throwing Axe / Small Throwing Knife 42c, Mining Pick / Skinning
    Knife 10c, and the three Apprentice tool bags/pouches 25c.
  - **Zlagk** (food & drink): twelve packs of 5 — Tough Jerky 25c,
    Refreshing Spring Water 25c, Ice Cold Milk 1s 25c, Haunch of Meat 1s 25c,
    Melon Juice 5s, Mutton Chop 5s, Sweet Nectar 10s, Wild Hog Shank 10s,
    Moonberry Juice 20s, Cured Ham Steak 20s, Morning Glory Dew 40s, and
    Roasted Quail 40s. Nine of these are newly defined items with
    foreverwiki-verified use effects, level requirements, sell prices, and
    icons (drinks are mage-only per §5.7).
  - **Kzan Thornslash** (weapons): Bastard Sword 1s 4c, Club 54c, Shortsword
    54c, Short Staff 1s 2c, Hand Axe 82c, Dirk 57c, Broad Axe 1s 7c, Large
    Club 72c — foreverwiki prices, a few copper below the Abbey's global
    costs for the same items.
- **Pack pricing in the shop schema** — `npc.shop` entries can now be plain
  key strings (legacy: one unit at the global `cost`), `{key, price}`
  (vendor-specific price), or `{key, count, price}` (foreverwiki pack deals,
  "Xc for N"). Packs are all-or-nothing: refused unless the full price is
  affordable and the remaining stack room is ≥ `count`. The shop UI shows
  "Buy 5 — 25c"-style labels and disables with "Not enough pack room".
- **Food/drink level gating** — `useFood`/`useDrink` now enforce the item's
  `reqLevel` (previously only equipping was gated), so Zlagk's level-15–45
  provisions can't be consumed early.
- **Stack caps aligned with foreverwiki** — Rough Arrow / Light Shot stack
  to 200 (exactly one pack); bread, spring water, jerky, and all Zlagk
  food/drink items stack to 20. Tough Jerky also gains foreverwiki's use
  effect (17 HP over 18s).

### Changed

- foreverwiki's fractional mana-restoration figures (Melon Juice "835.2
  mana over 24s", Sweet Nectar 1344.6) are rounded to the nearest int, per
  the existing convention (Abbey water 151.2→151, Goldshire milk 436.8→437).

## [0.22.0] - 2026-12-13

### Added

- **Valley of Trials mining** — the Orc starting zone gets its first ore
  deposit: Copper Vein (foreverwiki object 1731, `valley-copper-vein`,
  no skill minimum, 3 charges, 120s respawn) with foreverwiki's loot table
  (Copper Ore always; Rough Stone 44% for 1–2; Malachite, Tigerseye, and
  Shadowgem 1% each). Pyrite and Blood Shard are skipped — foreverwiki
  lists their rates as "not yet measured" (TODO.md). Note: foreverwiki
  labels this table "Classic data" (original 1.12 values) and it differs
  from the Wowhead-sourced Abbey table; both are kept as-sourced.
- **Norzsh sells mining tools** — the Junior Mining Trainer (267328) also
  stocks Mining Pick (10c), Blacksmith Hammer (18c), and Apprentice's
  Mining Pack (25c), foreverwiki single-unit prices, all previously
  defined items (cross-file shop references). Orc characters can now
  acquire a Mining Pick in the Valley.

### Changed

- Mining profession desc generalized ("around Northshire" → "mineral
  deposits") now that deposits exist in two zones.

## [0.21.0] - 2026-12-13

### Added

- **Valley of Trials quest chain** — 31 quests in `data/valley-of-trials.json`
  (foreverwiki-verified names, levels, steps, prereqs, XP): 21 implemented
  (Cutting Teeth, Sting of the Scorpid, Sarkoth parts 1–2, Vile Familiars
  792 + Ruzan's parts 1–2, Your Place In The World, and 12
  tablet/parchment delivery quests from Gornek to the class trainers) +
  10 skeleton entries for deferred quests. 5 quest givers flipped
  `implemented: true` (Gornek offers 16 ids; Kaltunk, Hana'zua, Zureetha
  Fargaze, Ruzan wire theirs); the 7 class trainers are turn-in-only;
  Galgar/Canaga/Thazz'ril stay inert with skeleton ids only. 10 quest
  reward items (armor/weapon choices — foreverwiki-verified stats,
  sellprices, duras, icons). Tablet/parchment quests are approximated as
  talk objectives (no accept-grants-item support — TODO.md); 1499's
  "one of: Piercing the Veil" prereq approximated with `reqQuest: 1485`;
  quest money is 0 everywhere (foreverwiki: "Money unknown").

## [0.20.0] - 2026-12-13

### Added

- **Orc race + Valley of Trials starting zone** — character creation now
  offers Human and Orc. Races carry a `startingLocation` (data-driven race →
  zone pairing): Human characters begin at Northshire Abbey, Orcs in the
  Valley of Trials (Durotar), with a `You begin your journey in …` arrival
  log line. New `data/valley-of-trials.json` (foreverwiki-sourced; verified
  ids/levels/drops/coords — invented values caveated in TODO): 7 mobs
  (Mottled Boar, Scorpid Worker, Vile Familiar, unique Sarkoth with his
  Mangled Claw drop, Lazy Peon, plus Adder & Hare critters) with live
  populations, 26 NPCs (10 inert quest givers pending the quest chain,
  Frang/Mai'ah class trainers, Norzsh mining trainer, Kzan/Huklah/Rarc
  repairers, flavor vendors), and 11 items. The Valley's only exit (Razor
  Hill) is locked, so it is a dead-end start zone for now; the quest chain,
  nodes, and vendor wares are deferred (TODO). Zone picture is a crop of
  foreverwiki's Durotar map.

## [0.19.0] - 2026-12-13

### Added

- **Mob populations & respawn timers** — every mob type now has a live
  population (`spawnCount` per mob, from the spawn-point counts
  forevermastery.com publishes — Classic data, caveat in TODO). The
  Creatures list shows `n/N here`; each victory spends one spawn, and
  emptying a type disables its `[Fight]` button and starts a 120 s respawn
  timer (`CONFIG.mobRespawnSec` — invented, matching the mining-node
  respawn; Forever documents none), after which the full population returns
  in one step. Depletion logs a line (unique spawns like Garrick Padfoot
  get singular wording) and the countdown refreshes live each second.
  Population state is per character in `state.mobs` (wowheadId →
  `{ remaining, readyAt }`), backfilled by `migrate()` without a
  SAVE_VERSION bump. Withdrawals don't spend spawns — only kills do.

## [0.18.0] - 2026-12-13

### Added

- **Mage rank 2 spells** — all six next ranks are now taught by Khelden
  Bremen: Fireball R2 (Lv 6, 1s), Frostbolt R2 (Lv 8, 2s), Frost Armor R2
  (Lv 10, 4s), Fire Blast R2 (Lv 14, 9s), Arcane Missiles R2 (Lv 16, 15s),
  and Frost Nova R2 (Lv 26, 50s). Levels, mana costs, and tuition prices
  verified against the outof.games "Mage Spells by Level in WoW Forever"
  guide; damage ranges captured from the Wowhead Forever spellbook change
  cards. Learning a rank 2 retires its rank 1 (new `replaces` skill field;
  the trainer shows "✓ Replaced by …" and the combat bar drops the old
  spell). Frost Armor R2 adds a chilling proc: attackers that land a hit
  may be slowed 30% for 5 rounds (new `frostSlowChance`/`frostSlowPct`
  session fields, reusing the existing slow debuff and its 50% cap).

## [0.17.0] - 2026-12-13

### Changed

- **All 13 mob loot tables and money brackets are now verified against
  foreverwiki's Classic drop tables** (the last invented-data batch). The
  game keeps curated subsets: every real drop that exists in the item DB got
  its measured rate (e.g. Timber Wolf Meat 50% → 80%, Garrick's Head stays
  100%, Shiny Red Apple added to the kobold mobs that really drop it), and
  invented drops absent from the real tables were removed (Melted Candle from
  Thug/Miner/Tunneler/Geomancer/Cutpurse/Bandit/Wizard, Stolen Books from the
  Rogue Wizard, Pyrite from the Geomancer). Garrick Padfoot's money bracket
  was way off (10–25c → real 3–9c); Forest Spider really drops 0 copper;
  Timber Wolf is a flat 3c (Wowhead Classic "Worth"). Drops not yet in the
  item DB (bandanas, Darnassian Bleu, Linen Cloth, candles, quest junk…) are
  skipped rather than invented — full list in `docs/TODO.md`.
- **Poor Copper Vein now requires Mining skill 1** (was 0; two Forever
  guides confirm), and **Apprentice's Mining Pack costs 25c** (was 26c;
  foreverwiki + corroboration). Kelsey Fargo's map coords corrected to
  [47.2, 32.2].

### Documented

- `docs/TODO.md`: Sunder Armor simplification accepted as-is; node respawn
  120s / 3 charges and mob XP `15 × maxLevel` resolved as unverifiable
  (exhaustive source search — nothing published); Kelsey Fargo's tuition
  stays free per foreverwiki; his tool prices verified. `docs/spec.md` §5.5
  now records the foreverwiki-sourced-loot policy.

## [0.16.0] - 2026-12-13

### Added

- **Quest reputation is awarded and tracked.** Turn-in now applies each
  quest's `reputation` map (e.g. Kobold Camp Cleanup → +100 Stormwind) to
  the character: a log line per faction gained, plus a **Reputation**
  section in the quest log listing every faction above zero. Standing is
  per character — saved with the character and mirrored into the roster;
  old saves get an empty map backfilled in `migrate()` (no SAVE_VERSION
  bump). Previously the `reputation` field was data-only and ignored by
  the engine. (Reputation has no effects yet — no rep-gated vendors in
  the prototype.)

## [0.15.0] - 2026-12-13

### Added

- **Reward modifiers — global tuning knobs for money and XP.** Three new
  `CONFIG` multipliers scale every reward at its source: `mobMoneyMult`
  (mob money drops), `mobXpMult` (mob XP awards, applied after the gray-XP
  penalty), and `questXpMult` (quest XP awards, via a new `Mechanics.questXp`
  helper so the completion log shows the modified amount). All default to `1`
  — matching WoW: Forever — so this is a no-op until tuned; future rebalancing
  is a one-line change instead of editing every mob and quest. Item-drop odds
  and the RNG stream are untouched.

## [0.14.1] - 2026-12-13

### Changed

- **Trainer tuition prices corrected to verified WoW: Forever values.** The
  invented price tags are replaced with the real trainer costs, from
  third-party Forever trainer tables (pewpewshop.chatium.ai, published
  2026-11-12, sourced from Wowhead Forever trainer data). Mage: Frostbolt
  50c → **1s**, Frost Nova 300c → **4s** (Fire Blast 1s and Arcane Missiles
  2s already matched). Warrior: Battle Shout 80c → **10c**, Rend 25c →
  **1s**, Charge 40c → **1s**, Thunder Clap 60c → **1s**, Hamstring 60c →
  **2s**, Demoralizing Shout 150c → **15s**. Level requirements already
  matched the real trainer levels. Sunder Armor keeps its invented 100c —
  the Forever trainer sells no rank 1. Early quests pay 42c and mobs drop
  0–11c, so tuition now leans on idle farming; skills stay optional and
  progression is not blocked. See `docs/TODO.md`.

## [0.14.0] - 2026-12-13

### Added

- **Character switcher — multiple characters per player.** Every completed
  character is now mirrored to a roster under a new localStorage key
  `idlewow.chars.v1` (full save objects, keyed by a new `player.id`, newest
  first); the active character remains mirrored to `idlewow.save.v1`. Old
  saves join the roster automatically (`migrate()` backfills `player.id`, no
  SAVE_VERSION bump). Ore nodes and food/drink buffs are per-character.

### Changed

- **Reset button replaced by a Characters button** in the header. The new
  overlay lists every saved character (class icon, name, `Lv N Race Class`,
  last-saved time) with **Play** (switches, fully resetting session state)
  and **Delete** (with confirmation; deleting the current character clears
  the active save and re-opens creation — the old Reset behavior), plus
  **New Character**, which parks the current character on the roster and
  opens a fresh creation overlay.

## [0.13.0] - 2026-12-13

### Added

- **Quest-state icons on questgivers (feedback #3).** The People list now
  shows WoW-style `?` / `!` markers in front of NPC names so players can see
  at a glance which NPCs have quest business with them. First match wins:
  1. **Yellow `?`** — a ready quest turns in at this NPC;
  2. **Yellow `!`** — a quest is available to accept here;
  3. **Gray `?`** — an active (not yet turned-in) quest is tied to this NPC
     (as giver or turn-in);
  4. **Gray `!`** — a quest here is level-locked for the player;
  5. no icon.
  Implemented as small inline SVGs (`questIconFor` / `questMarkSvg` in
  `ui.js`) with tooltips and aria-labels — no Wowhead icons exist for these
  markers. Quests blocked only by a prerequisite quest get no icon. The scan
  uses the same `npc.questIds` source the NPC talk panel offers quests from,
  so an icon always matches what talking to the NPC would show.

## [0.12.1] - 2026-12-13

### Changed

- **Header bar order and labels.** The XP bar now sits **above** the HP bar
  (mana stays at the bottom), and the bar readouts put the label **after**
  the numbers: `x/y XP`, `x/y HP`, `x/y Mana` (buff suffixes like
  `(+N/s)` remain last).

## [0.12.0] - 2026-12-13

### Changed

- **WoW-style player frame header (feedback #1 + #4, merged).** The old
  "Lv X HP x/y XP x/y" text line is replaced by a proper unit-frame-style
  header row:
  - the **level inside a circle**, placed before the bars;
  - **HP as a red bar** on top, spanning almost the full screen width
    (WoW-style gradient fill, inset border, overlaid `x/y` numbers);
  - **XP as a purple bar** below it;
  - mages additionally get a **blue mana bar** (hidden for warriors),
    replacing the old `Mana x/y` text readout;
  - bars carry `role="meter"` ARIA values and animate their fill width
    (disabled under `prefers-reduced-motion`).
- **Quest Log / Inventory moved into the header** top row (next to money
  and Reset); the location view's action bar now only shows exits.

## [0.11.1] - 2026-12-13

### Fixed

- **Quest items were never removed on quest completion (TODO bug).**
  `completeQuest` now hands in each collect objective for real: it removes
  exactly the required count via `Mechanics.removeItems` and logs
  "You hand over N × …".
- **Inventory quest-item count could exceed the quest-text count (TODO bug).**
  Unified rule: excess quest-item drops do **not** land.
  - Quest items only drop while an active quest still needs them, capped at
    the remaining need (new `collectNeedFor` helper), in both loot paths
    (combat and mining). Side effect: Garrick's Head (100% drop) no longer
    drops unless "Peace at Last" (Q6) is active.
  - `progressCollect` counts the amount actually granted, so quest progress
    stays truthful even when the pack is full.
  - Tough Wolf Meat stays non-edible on purpose (eating it would break Q33).
- **Turn-in log lines appeared only after the next action** (found in
  playtesting): `completeQuest` re-rendered the NPC view with a bare
  `renderNpc()`, skipping `renderLog()` — it now calls the full `render()`,
  so the hand-over/reward/complete lines and the pinned banner update
  immediately.

## [0.11.0] - 2026-12-13

### Added

- **Mage class (feedback #8).** A second playable class with a Mana resource:
  `classes.mage` (Wowhead class id 8, real class icon, description), a
  creation card, and header readout `Mana x/y` (blue; hidden for warriors).
  Mana pool is `100 + 10×(level−1)`; fights start at full mana; mana does
  **not** regenerate in combat; out of combat it regens
  `max(1, 1% of max mana)`/s alongside HP; level-ups refill it. (Pool and
  regen constants are invented — see `docs/TODO.md`.)
- **Six Mage spells (rank 1)** with mana costs and real spell icons; damage
  ranges captured from the Wowhead Forever spellbook pages:
  - **Fireball** (Lv 1, 30 mana, free starting skill): 15–23 fire + burn
    2/round ×5 (new `burnTicks` DoT mechanic).
  - **Frost Armor** (Lv 1, 60 mana, free starting skill): +30 armor for the
    battle (`session.armorBonus`, stacks additively with equipped armor).
  - **Frostbolt** (Lv 4, 25 mana): 18–21 frost + 40% slow ×5 rounds.
  - **Fire Blast** (Lv 6, 40 mana): 27–35 fire, instant.
  - **Arcane Missiles** (Lv 8, 85 mana): channels 22–28 arcane ×3 rounds
    (new `channelTicks` mechanic).
  - **Frost Nova** (Lv 10, 55 mana): 21–24 frost + root ×5 rounds (rooted
    mobs skip their attack — new `rootTicks` mechanic).
  Tuition prices (50c/100c/200c/300c) are invented — see `docs/TODO.md`.
- **Khelden Bremen is now a `<Mage Trainer>`** (`trainsClass: "mage"`) with
  mage-tailored dialogue and the four purchasable spells (mana costs shown).
  The warrior skill shop moved to **Llane Beshere**, now titled
  `<Warrior Trainer>` with `trainsClass: "warrior"`.
- **Mana drinks work.** `Mechanics.useDrink` mirrors the food system: mages
  only, refused at full mana, a second drink replaces the first, mana
  heal-over-time with a fractional accumulator, header shows `Mana x/y (+N/s)`
  while feeding. The inventory **Use** button is enabled for drinks
  (previously disabled pending this release).
- New effect types in `useSkill`: `fireball`, `frostarmor`, `frostbolt`,
  `fireblast`, `arcane-missiles`, `frostnova`. Mage auto-attack uses the
  shared `weapon` slot (staff) and deals base damage even unarmed.

### Changed

- The combat overlay's resource row is class-driven: red Rage bar for
  warriors, blue Mana bar for mages, with a resource label.
- `canUseSkill`/`useSkill` now check the class resource generically
  (`manaCost` on mage spells vs `rageCost` on warrior skills); skill buttons
  show mana cost and disable when short.
- Save schema: `player.mana` (default 0) and `player.drink` (default null)
  backfilled in `migrate()` — no SAVE_VERSION bump.

## [0.10.0] - 2026-12-13

### Added

- **Passive out-of-combat health regeneration.** The player regenerates
  `max(1, 1% of max HP)` per second while out of combat, in every location
  (rates tunable via `CONFIG.regenPctPerSec` / `CONFIG.regenMinPerTick`).
- **Food and drink effects.** Edibles now carry a `use: { hp, sec }`
  heal-over-time effect (values verbatim from WoW Classic tooltips, since
  Wowhead Forever documents no eating effects): Tough Hunk of Bread and
  Shiny Red Apple (+61 HP / 18s), Dalaran Sharp (+244 HP / 21s). Eating is
  refused at full HP, replaces any active meal, stacks with passive regen,
  caps at max HP, and survives reloads (an expired meal pays out its
  remainder and logs "You finish your meal."). While feeding, the header
  shows `HP x/y (+N/s)`.
- Drinks (Ice Cold Milk, Refreshing Spring Water) carry `use: { mana, sec }`
  effects, but mana is not implemented yet: their inventory **Use** button is
  disabled with a tooltip. This activates with the Mage class.

### Changed

- Inventory entries for edibles show their use effect
  (`use: +61 HP over 18s`) and a **Use** button.
- The one-second idle tick now also drives regen and ore-node respawns.
- `player.feed` is stored in the save (backfilled to `null` for older saves;
  no SAVE_VERSION bump).

### Removed

- **The Rest button is gone.** Recovery is now passive regen + food (§5.7 of
  the spec), which replaces the old "Rest is Northshire-abbey-only" design.

### Fixed

- Clicking any button while the game is still loading no longer throws
  (`onClick` guards against a null state).

## [0.9.0] - 2026-12-13

### Added

- **Race selection at character creation.** The creation overlay now has a
  Race step (between Gender and Class). Only **Human** is playable for now;
  the picker is data-driven from a new `races` array in the base data, so more
  races can be added later without UI changes. No racial traits yet — this
  lays the groundwork for future `reqrace` quest restrictions.
- `player.race` is stored in the save. Existing (pre-v0.9.0) saves are
  migrated to `'human'` on load (no SAVE_VERSION bump).
- The header now shows the race alongside the class: `Name (Human Warrior)`.

### Changed

- Character creation requires a race selection (like class) before the
  "Begin Adventure" button enables.

## [0.8.0] - 2026-12-12

### Added

- **Goldshire — the second location.** Exits are now data-driven with an
  `unlocked` flag: travel between Northshire Abbey and Goldshire is free and
  unlimited (locked exits, e.g. Northshire Valley, stay disabled). The
  player's location persists in the save; pre-v0.8.0 saves are migrated back
  to the abbey (no SAVE_VERSION bump).
- **Goldshire content** from Wowhead Forever (extracted 2026-12-12):
  - 8 NPCs — Marshal Dughan (quest giver), Lyria Du Lac (warrior trainer),
    vendors Innkeeper Farley (food/drink), Tharynn Bouden (trade supplies +
    tools), Nordun Steadysight (bows/blunderbusses/ammo + repairs), and
    repairers Corina Steele, Kurran Steele, Andrew Krighton.
  - 5 mobs — Kobold Tunneler, Kobold Geomancer, Defias Cutpurse, Defias
    Bandit, Defias Rogue Wizard (Lv 5–10, hostile). Money brackets around
    the verbatim Wowhead "Worth" averages; loot reuses Northshire items
    (invented chances — see `docs/TODO.md`).
  - 17 items — shortbows + Hornwood Recurve Bow, blunderbusses, ammo
    (flavor goods), trade supplies, tools, food/drink, and the Pikeman
    Shield (quest 54 reward). Ranged weapons use the `weapon` slot (no
    ranged slot in the prototype).
  - A Copper Vein mining node (same loot table as the abbey's).
- **Quest chain completion**: optional `reqQuest` field chains 15 → 21 → 54.
  "Report to Goldshire" (54) is accepted at the abbey and turned in at Marshal
  Dughan in Goldshire — the first cross-location turn-in — rewarding the
  Pikeman Shield (+50 Stormwind rep, data only).
- Quest 91772 "Shhh! We're Hunting Kobolds" is data-only (the real
  click-to-follow-tracks objective is unsupported; race/class limits
  unenforceable — noted in `docs/TODO.md`).
- Location pictures are data-driven per location (`picture` +
  `pictureCaption`); Goldshire shows a real Elwynn Forest zone screenshot
  (generic — TODO: replace with a Goldshire-specific shot).

### Changed

- **Multi-location data layout**: `data/goldshire.json` is a location-only
  file; `data/northshire-abbey.json` remains the base (globals + its own
  content). `js/data.js` fetches all files, tags entries with their location,
  and merges them; the UI filters NPCs/mobs/nodes per location.
- Rest is now Northshire-abbey-only (the hearth); the Rest button is disabled
  elsewhere.
- Page title → "Idle WoW — Elwynn Forest"; welcome/quest-log/reset strings
  updated for the two-location world.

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