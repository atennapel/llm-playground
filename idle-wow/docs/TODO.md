# idle-wow — TODO & data assumptions

Data points in the game that are **not** verbatim Wowhead Forever data:
invented values, guesses, or design decisions. Correct these against the real
game / source when possible. (Everything else in `data/northshire-abbey.json`
comes from wowhead.com/forever pages extracted 2026-12-11/12.)

## Mining (v0.6.0)

- [ ] **Node respawn time = 120s** — invented for pacing; Wowhead doesn't
  document node respawn timers. Verify against the live game.
- [ ] **Node charges = 3 swings per node** — invented for pacing (each swing
  = one "Mine" click; node depletes after 3). Real game likely has a cast bar
  / different charge model. Verify.
- [x] **Mining skill cap = 15** — RESOLVED: all three profession books state
  verbatim "Cannot raise [Mining] skill over 15" (Wowhead Forever item pages),
  confirming the prototype cap.
- [ ] **Kelsey Fargo teaching cost = Free** — his Wowhead page lists the cost
  as "(??)" (undocumented). Defaulted to free. Verify the real fee.
- [x] **Gem sell prices** — RESOLVED via embedded `sellprice` JSON (copper):
  Malachite 15c, Shadowgem 250c (2s 50c), Tigerseye 100c (1s).
- [x] **Rough Stone count 1–2 / Copper Ore count 1** — RESOLVED via row HTML:
  Rough Stone row has a `wh-icon-text` "1-2" badge on the Copper Vein page;
  Copper Ore has none (= always 1). Poor Copper Vein shows no badges (= 1).
- [x] **Quality colors** — RESOLVED: Copper Ore/Rough Stone q1 (white),
  Pyrite/Malachite/Shadowgem/Tigerseye q2 (green). "Scarce" on Pyrite is a
  label; its quality class is q2.
- [ ] **Poor Copper Vein skill requirement = 0** — from a third-party guide
  ("No minimum"); not verified on Wowhead.
- [ ] **Kelsey Fargo also sells** Mining Pick, Blacksmith Hammer,
  Apprentice's Mining Pack (his "Sells (3)" tab) — NOT implemented as a
  vendor (Danil already sells the pick + pack; hammer prices unextracted).
  He is implemented as the Mining trainer only.
- [ ] **Quest 91752 "The Big Picture"** — RESOLVED contents (Wowhead, still
  out of scope): elite Lv 3, Kelsey Fargo → Marshal McBride; kill Shinyfinder
  Narf (head kobold, back of the mine) for a Sack of "Picture" Books;
  320 XP + 100 Stormwind rep. The mine is in Northshire Valley (not in the
  prototype), so it stays unimplemented.
- [x] **Quest 91745 "Mining Consultant" turnIn** — Wowhead shows Kelsey Fargo
  (247226) ENDS it; data previously said Brother Paxton (951). Fixed to 247226.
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

## Known scope exclusions (decided, not bugs)

- Rockslicer (item 872) throwing axe: ignored (out of scope).
- Only Northshire Abbey; Elwynn nodes Copper Vein + Poor Copper Vein only.
- Quest 91752 "The Big Picture": contents known (see above) but the kobold
  mine is in Northshire Valley — out of prototype scope.