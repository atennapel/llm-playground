# Idle WoW — Prototype Implementation Plan

**Status:** Draft v1
**Date:** 2026-02-05
**Spec:** [`docs/spec.md`](spec.md) (all section references below point to it)

This plan turns spec §10 milestones into concrete, ordered tasks. Each task
lists what to build, the files it touches, and an acceptance check. Tasks
within a phase can be done in parallel; phases are sequential except where
noted.

---

## Ground rules

- **Stack:** vanilla HTML/CSS/JS (ES2020+), no frameworks, no build step, no
  runtime dependencies. Static files only, served over HTTP.
- **File layout** is fixed by spec §8.2 — don't add files outside it unless a
  task explicitly introduces one.
- **Pure logic stays DOM-free:** everything in `js/mechanics.js` and
  `js/state.js` must be testable from Node or the console without a browser.
- **Data is committed, never fetched at runtime from Wowhead** (spec §3).
- Every phase ends with a manual browser check against the phase's acceptance
  list; the full prototype is accepted against spec §11.

---

## Phase 1 — Data extraction (spec milestone 1)

Goal: a complete, validated `data/northshire-abbey.json`.

### Task 1.1 — Resolve outstanding Wowhead data

- [ ] Fetch creature pages for mobs 257, 80, 69, 40, 30, 38, 103 and record
      `Health: <n>` values (spec §9.4). Use direct tab navigation in the
      in-app browser, spaced ~3s apart, to avoid the AWS WAF rate limit
      (plain `fetch` gets blocked; a "Human Verification" response means back
      off).
- [ ] Resolve item ids → names/quality for reward choices: 80, 6070, 2186,
      2691, 11192, 6076, 60, 3070, 247846, 247841, 247840 (via item pages or
      `Gatherer.addData(3)` blocks).
- [ ] Resolve quest-item Wowhead ids: Tough Wolf Meat, Stolen Book,
      Garrick's Head.
- [ ] Confirm money units (assume copper) and names for junk loot items
      (e.g. Melted Candle 755, Refreshing Spring Water 159).
- [ ] If WAF stays blocked, proceed with the formula fallbacks already defined
      in spec §5.4/§9.4 and record unresolved ids as `null` — **do not block
      the prototype on scraping.**

**Accept:** every mob has a health value (sourced or fallback); every item
referenced by any quest/mob has a name.

### Task 1.2 — Write the data file

- [ ] Create `data/northshire-abbey.json` following spec §6 schemas exactly:
      `version`, `source`, `location` (incl. 2 locked exits), `npcs` (spec
      §9.1 roster: 8 quest givers + 6 trainers + 6 vendors/repairers + spirit
      healer, with `implemented: false` for non-questgiver services), `mobs`
      (spec §9.2 roster of 8), `quests` (the 8 implemented quests of spec
      §9.3 with objectives parsed from the summaries; `implemented: false`
      for the data-only list), `items` (all referenced items as slugs).
- [ ] Tune loot tables per spec §5.5: quest items drop at 40–60% on their
      target mobs (Timber Wolf → Tough Wolf Meat ~50%; Kobold Laborer/Worker →
      Stolen Book ~45%); Garrick Padfoot drops Garrick's Head 100%; junk loot
      5–15%; money drops small (0–3c for vermin, scaled by level).
- [ ] Write short static `dialogue` strings for each quest giver (1–2 lines,
      flavor; trainers/vendors get a generic one-liner).

**Accept:** JSON parses; cross-reference check passes — every
`giver`/`turnIn`/objective `target` id exists in `npcs`/`mobs`; every loot
`item` and `itemChoices` entry exists in `items`; every NPC `questIds` entry
exists in `quests` and vice versa.

### Task 1.3 — Validate against spec §11 quests

- [ ] Walk the 8-quest chain on paper: can the player reach level 5 from
      quest + mob XP alone with the spec's XP curve (`200 × level`)?
      Quests give 40+170+170+170+250+35+450+335 = 1620 XP; mobs fill the
      gap. Adjust mob XP or quest XP only if the chain is unplayably grindy
      (> ~10 minutes of expected clicks) or trivially skippable.

**Accept:** expected progression to finish the chain is roughly level 4–6.

---

## Phase 2 — App shell (spec milestone 2)

Goal: the static location view renders from real data. Can run in parallel
with Phase 1 once the JSON schema is agreed (use a stub data file if needed).

### Task 2.1 — `index.html`

- [ ] Replace the current one-line stub with the full page: `<header>` status
      bar, four view containers (`#view-location`, `#view-npc`,
      `#view-questlog`, `#view-inventory`, only one visible at a time), log
      section, script tags for the four JS modules (plain `<script>`, ordered
      data → state → mechanics → ui).
- [ ] Semantic markup; all interactive elements are `<button>` (spec §7.5).

**Accept:** page loads over `python3 -m http.server`, no console errors,
views are empty containers.

### Task 2.2 — `css/style.css`

- [ ] Simple monospace/system-font text styling; two-column People/Creatures
      layout via flexbox/grid that stacks below ~600px (spec §7.1).
- [ ] Status bar, log area (fixed max-height, scroll), disabled-button style
      (reduced contrast), view visibility toggle (`.hidden`).
- [ ] **No animations/transitions anywhere** (spec §2, §11).

**Accept:** layout matches the spec §7.1 wireframe at desktop and mobile
widths.

### Task 2.3 — `js/data.js`

- [ ] `loadData()` fetches `data/northshire-abbey.json`, stores it on a
      `GAME_DATA` global, builds lookup maps (`npcById`, `mobById`,
      `questById`, `itemByKey`).
- [ ] On fetch failure show the spec §8.3 error message ("Serve this
      directory over HTTP…").

**Accept:** console shows populated lookup maps; error path works when
opening via `file://`.

### Task 2.4 — Location view rendering (`js/ui.js` skeleton)

- [ ] `renderLocation()` draws status bar (level, HP, XP, money placeholder
      values), location name/description, People list (NPC name + `[Talk]`),
      Creatures list (name, level range, HP + `[Fight]`), exits row (all
      disabled + "(locked)"), action bar (`[Quest Log]`, `[Inventory]`,
      `[Rest]`, `[Reset]`).
- [ ] Minimal view-switch helper (`showView(name)`); buttons wired but most
      actions stubbed with a log line ("not implemented yet").

**Accept:** full Northshire roster renders; locked exits disabled; log area
present. — **Phase 2 done** (spec milestone 2).

---

## Phase 3 — State, mechanics, quests (spec milestones 3–4, persistence 5)

Mechanics can be written before or alongside the quest UI since it is pure
logic; combat UI depends on state + mechanics.

### Task 3.1 — `js/state.js`

- [ ] Player state object matching spec §6.5 save schema: `level, xp, hp,
      money, inventory, location`, `quests` (id → `{state, progress}`),
      `completedQuests`, `stats`.
- [ ] Derived stats: `maxHp(level) = 100 + 10×(level−1)`, XP needed
      `= 200×level` (spec §5.4, §5.6).
- [ ] `saveGame()` / `loadGame()` / `resetGame()` against localStorage key
      `idlewow.save.v1`, with version check and corrupt-save fallback to a
      fresh state (spec §6.5, §8.3).
- [ ] Money formatting helper (copper/silver/gold, spec §5.5).
- [ ] Mutators that always save: `addXp`, `addMoney`, `addItem`, `setHp`,
      `acceptQuest`, `completeQuest`, `bumpProgress`.

**Accept:** Node/console smoke test: mutate, save, reload, state restored;
bad JSON in the key falls back to fresh state.

### Task 3.2 — `js/mechanics.js`

- [ ] `CONFIG` object with every tunable from spec §5.4–5.6 (damage formula,
      round limit 12, gray-XP rule, XP curve, retreat HP 25%, log cap 100).
- [ ] `resolveFight(mob, player) → { log: string[], victory, xpGained,
      moneyGained, loot: [{key, count}] }` — pure function, injected RNG
      (defaults to `Math.random`) so it is testable.
- [ ] `rollLoot(mob, rng)` per loot tables.
- [ ] `grantXp(player, amount) → { leveledUp, newLevel }` with the level-up
      full-heal rule (spec §5.6).
- [ ] `applyKillProgress(quests, mobId)` / `applyCollectProgress(quests,
      itemKey, count)` / `applyTalkProgress(quests, npcId)` returning updated
      progress + newly `ready` quests.
- [ ] `questStatus(quest, state, playerLevel)` → `available | active | ready`
      incl. level-requirement and `implemented` filtering (spec §5.2–5.3).

**Accept:** scripted Node tests — a level-1 player vs Kobold Vermin (55 HP)
wins in ~6–7 rounds on average, never in 0; gray XP applies above level 5
vs vermin; quest progress flips 7→ready at 10 kills.

### Task 3.3 — NPC dialog view + quest accept/turn-in (`js/ui.js`)

- [ ] `renderNpc(npcId)`: dialogue, quest list with `[Accept]` (available &
      level OK), progress lines (active), `[Turn In]` (ready), grayed rows
      with level requirement otherwise; `[Back]`.
- [ ] Accept flow: state mutation + log line.
- [ ] Talk objectives complete on dialog open (spec §5.2).
- [ ] Turn-in flow: XP + money grant, level-up log, quest → completed;
      reward-choice rendering with per-choice buttons when `itemChoices` is
      set (spec §7.2).
- [ ] Quest log view (`renderQuestLog`): active/ready with full progress,
      completed section collapsed (spec §7.3).

**Accept:** spec §11 items "A Threat Within" end-to-end and "Reward choice
presented on turn-in" pass manually.

### Task 3.4 — Combat UI (`js/ui.js` + wiring)

- [ ] `[Fight]` → `resolveFight` → append round log lines, apply XP/money/
      loot/inventory, kill- and collect-objective progress, defeat handling
      (HP → 25% of max, log message), rest button (HP → max).
- [ ] Log auto-scrolls, capped at 100 entries (spec §7.5).
- [ ] Stats counters (`kills`, `defeats`) update.

**Accept:** spec §11 combat items pass: Kobold Vermin fight logs rounds and
grants XP+loot, quest 7 progress increments, 8 Tough Wolf Meat completes
quest 33, defeat sets 25% HP, rest restores. — **Phases 3–5 functionally
done** (milestones 3, 4, 5).

### Task 3.5 — Persistence wiring + reset

- [ ] Save after every mutating action (3.1 mutators already do this); load
      on startup before first render; `[Reset]` with `confirm()` clears the
      key and reloads fresh state.

**Accept:** spec §11 reload + reset items pass.

---

## Phase 6 — Deploy (spec milestone 6)

### Task 6.1 — GitHub Pages

- [ ] Verify repo Pages settings: source = `main` branch (repo root; the game
      lives under `/idle-wow/`).
- [ ] Commit all files (`idle-wow/index.html`, `css/`, `js/`, `data/`,
      `docs/`) and push to `main`.
- [ ] Load `https://atennapel.github.io/llm-playground/idle-wow/` and run the
      full spec §11 checklist there (not just localhost).

**Accept:** spec §11 checklist fully green on the live URL.

---

## Phase 7 — Stretch (optional, only after Phase 6)

- Repeat-fight toggle on mobs (idle flavor): auto-refight every N seconds
  until player clicks stop; reuses `resolveFight`.
- Vendor shops for Janos Hammerknuckle / Brother Danil (buy junk items with
  money).
- Unlock the Northshire Valley exit: second location file
  `data/northshire-valley.json` + location switch logic (the data model is
  already per-location; `player.location` already exists in the save).

---

## Sequencing summary

```
Phase 1 (data)      ──► Task 1.1 → 1.2 → 1.3
Phase 2 (shell)     ──► 2.1 → 2.2 ∥ 2.3 → 2.4        (can start after schema agreed)
Phase 3–5 (game)    ──► 3.1 ∥ 3.2 → 3.3 → 3.4 → 3.5
Phase 6 (deploy)    ──► 6.1
Phase 7 (stretch)   ──► optional
```

Critical path: **1.2 → 2.4 → 3.2 → 3.4 → 6.1.**

## Risks & mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Wowhead WAF blocks remaining data collection | Mobs lack real HP; some item ids unknown | Fallbacks already specified (spec §5.4, §9.4); ship with `null` ids and formula HP |
| XP/loot balance makes chain grindy or trivial | Prototype unfun | Task 1.3 paper check; `CONFIG` constants make rebalancing a one-line change |
| `fetch` + module ordering bugs on `file://` | Broken local dev | Documented HTTP-server requirement + explicit error message (spec §8.3) |
| Save-schema drift during development | Corrupt player saves | Versioned key `idlewow.save.v1`; bump on schema change, discard old saves |
| localStorage unavailable (private mode) | No persistence | Wrap in try/catch; game still playable, log a warning once |