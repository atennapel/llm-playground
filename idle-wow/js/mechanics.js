// mechanics.js — pure game logic, no DOM. All tunable constants in CONFIG.
// Functions take (…, rng) where rng is a () => [0,1) function, so combat and
// loot are testable in isolation. See docs/spec.md §5.
window.Mechanics = (function () {
  const CONFIG = {
    // Player
    baseHp: 100,          // maxHp = 100 + 10×(level−1)
    hpPerLevel: 10,
    dmgBase: 6,           // player dmg = (6 + 2×level) + rand(0..4)
    dmgPerLevel: 2,
    dmgRoll: 4,
    // Mobs
    mobDmgBase: 2,        // mob dmg = 2 + maxLevel + rand(0..2)
    mobDmgRoll: 2,
    fallbackHp: 15,       // mob hp fallback = 25 + 15×maxLevel
    fallbackHpBase: 25,
    fallbackXpPerLevel: 15, // mob xp fallback = 15×maxLevel
    // Combat
    maxRounds: 12,        // after 12 ticks the player withdraws (defeat)
    defeatHpFrac: 0.25,   // retreat sets HP to 25% of max
    rageMax: 100,         // rage caps at 100
    ragePerHit: 10,       // rage gained per auto-attack
    maxSlowReduction: 0.5, // slow + demoralize cap at 50% damage reduction
    combatTickMs: 700,    // ms per combat tick (normal)
    combatSkipTickMs: 90, // ms per combat tick (fast-forward)
    // Leveling
    xpPerLevel: 200,      // XP needed for L→L+1 is 200×L
    // Gray XP penalty
    grayDelta: 3,         // playerLevel > mob.maxLevel + 3
    grayXpFactor: 0.25,
    // Reward modifiers (v0.15.0) — global multipliers; Forever = 1
    mobMoneyMult: 1,      // × mob money drops (rollLoot)
    mobXpMult: 1,         // × mob XP awards (mobXp)
    questXpMult: 1,       // × quest XP awards (questXp)
    // Equipment & vendors
    duraLossChance: 0.1,     // per hit taken: chance each equipped dura item loses 1 point
    repairCostPerPoint: 1,   // copper per missing durability point
    armorMitPerPoint: 0.004, // each armor point mitigates 0.4% of damage taken…
    maxArmorMitigation: 0.3, // …capped at 30%
    // Mining
    miningSkillCap: 15,      // mining skill maxes at 15 in this prototype
    mineToolKey: 'mining-pick', // the one required tool
    // Mob populations (v0.19.0)
    mobRespawnSec: 120,      // depleted mob types return after this long…
                             // (invented, like the 120s node respawn — Forever's
                             // spawn timers are undocumented)
    // Recovery & food (v0.10.0)
    regenPctPerSec: 0.01,   // passive OOC regen: 1% of max HP per tick…
    regenMinPerTick: 1,     // …but at least 1 HP so low levels regen too
    // Mana (v0.11.0, Mage class)
    baseMana: 100,          // maxMana = 100 + 10×(level−1), mages only
    manaPerLevel: 10,
    manaRegenPctPerSec: 0.01, // OOC mana regen mirrors HP regen…
    manaRegenMinPerTick: 1    // …min 1/tick. No mana regen in combat.
  };

  function randInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  // ----- Derived stats (from level / mob data) -----

  function maxHp(level) {
    return CONFIG.baseHp + CONFIG.hpPerLevel * (level - 1);
  }

  function maxMana(level) {
    return CONFIG.baseMana + CONFIG.manaPerLevel * (level - 1);
  }

  // Mages only (v0.11.0): every other class has no mana pool (0), so the
  // combat overlay hides the resource row and drinks refuse non-mages.
  function manaMax(player) {
    return player && player.class === 'mage' ? maxMana(player.level) : 0;
  }

  function xpNeeded(level) {
    return CONFIG.xpPerLevel * level;
  }

  function mobHealth(mob) {
    return typeof mob.health === 'number'
      ? mob.health
      : CONFIG.fallbackHpBase + CONFIG.fallbackHp * mob.maxLevel;
  }

  function mobXp(mob, playerLevel) {
    let xp = typeof mob.xp === 'number' ? mob.xp : CONFIG.fallbackXpPerLevel * mob.maxLevel;
    if (playerLevel > mob.maxLevel + CONFIG.grayDelta) {
      xp = Math.floor(xp * CONFIG.grayXpFactor);
    }
    return Math.floor(xp * CONFIG.mobXpMult);
  }

  // Quest XP award: raw quest XP × the global quest-XP modifier (v0.15.0).
  function questXp(quest) {
    return Math.floor((quest.xp || 0) * CONFIG.questXpMult);
  }

  // ----- Combat (tick-based session) -----
  // Combat is resolved one tick at a time so the player can spend Rage on
  // skills between blows. createCombat() sets up the session; combatTick()
  // advances one round; useSkill() applies an immediate skill. The UI drives
  // the loop (see ui.js) — these functions stay pure/DOM-free.

  function createCombat(mob, player, itemOf) {
    return {
      mobHp: mobHealth(mob),
      playerHp: player.hp,
      rage: 0,
      tick: 0,
      over: false,
      result: null, // 'victory' | 'defeat' | 'withdraw'
      // Gear snapshot (recomputed per tick from equipped items)
      itemOf: itemOf || null,
      // debuffs on the mob
      rendTicks: 0, rendDmg: 0,
      stunTicks: 0,
      slowPct: 0, slowTicks: 0,
      missPct: 0, missTicks: 0,
      demoralPct: 0, demoralTicks: 0,
      sunderStacks: 0, sunderPct: 0,
      chargeUsed: false,
      burnTicks: 0, burnDmg: 0,                   // Fireball DoT (v0.11.0)
      channelTicks: 0, channelMin: 0, channelMax: 0, // Arcane Missiles
      rootTicks: 0,                               // Frost Nova root
      // buffs on the player
      shoutPct: 0, shoutTicks: 0,
      armorBonus: 0,                             // Frost Armor (v0.11.0)
      // Frost Armor Rank 2 (v0.18.0): chance the attacker gets chilled
      frostSlowChance: 0, frostSlowPct: 0, frostSlowTicks: 0
    };
  }

  // ----- Gear helpers (pure; itemOf is an injected key→item lookup) -----

  // Weapon DPS only counts while the weapon has durability > 0.
  function weaponDps(player, itemOf) {
    const key = player.equipment && player.equipment.weapon;
    if (!key || !itemOf) return 0;
    const w = itemOf(key);
    if (!w || !w.dps) return 0;
    const cur = player.durability ? player.durability[key] : undefined;
    if (cur !== undefined && cur <= 0) return 0;
    return w.dps;
  }

  // Sum of armor on equipped items still above 0 durability.
  function totalArmor(player, itemOf) {
    if (!player.equipment || !itemOf) return 0;
    let armor = 0;
    Object.keys(player.equipment).forEach(function (slot) {
      const key = player.equipment[slot];
      if (!key) return;
      const it = itemOf(key);
      if (!it || !it.armor) return;
      const cur = player.durability ? player.durability[key] : undefined;
      if (cur !== undefined && cur <= 0) return;
      armor += it.armor;
    });
    return armor;
  }

  // Armor mitigation fraction (0..maxArmorMitigation).
  function armorMitigation(armor) {
    return Math.min(CONFIG.maxArmorMitigation, armor * CONFIG.armorMitPerPoint);
  }

  // Each equipped item with durability has duraLossChance to lose 1 point
  // when the player takes a hit. Mutates player.durability; returns
  // [{ key, item, current }] for items that lost a point.
  function wearEquipped(player, rng, itemOf) {
    const worn = [];
    if (!player.equipment || !player.durability || !itemOf) return worn;
    Object.keys(player.equipment).forEach(function (slot) {
      const key = player.equipment[slot];
      if (!key) return;
      const it = itemOf(key);
      if (!it || !it.dura) return;
      const cur = player.durability[key];
      if (typeof cur !== 'number' || cur <= 0) return;
      if (rng() < CONFIG.duraLossChance) {
        player.durability[key] = cur - 1;
        worn.push({ key: key, item: it, current: cur - 1 });
      }
    });
    return worn;
  }

  function playerDamage(session, player, rng, mult) {
    let d = CONFIG.dmgBase + CONFIG.dmgPerLevel * player.level + randInt(rng, 0, CONFIG.dmgRoll);
    d += Math.round(weaponDps(player, session.itemOf));
    d = d * (1 + session.shoutPct) * (1 + session.sunderPct) * (mult || 1);
    return Math.max(1, Math.round(d));
  }

  function mobDamage(session, mob, player, rng) {
    let d = CONFIG.mobDmgBase + mob.maxLevel + randInt(rng, 0, CONFIG.mobDmgRoll);
    const reduction = Math.min(CONFIG.maxSlowReduction, session.slowPct + session.demoralPct);
    d = d * (1 - reduction);
    d = d * (1 - armorMitigation(
      totalArmor(player, session.itemOf) + (session.armorBonus || 0)));
    return Math.max(1, Math.round(d));
  }

  // Advances one combat round. Returns [{ text, cls }] lines to display.
  function combatTick(session, mob, player, rng) {
    const lines = [];
    if (session.over) return lines;
    session.tick += 1;

    // Player auto-attack (+ rage gain).
    const pd = playerDamage(session, player, rng, 1);
    session.mobHp -= pd;
    session.rage = Math.min(CONFIG.rageMax, session.rage + CONFIG.ragePerHit);
    lines.push({ text: 'You strike ' + mob.name + ' for ' + pd + '.' });

    // Rend bleed.
    if (session.rendTicks > 0) {
      session.mobHp -= session.rendDmg;
      session.rendTicks -= 1;
      lines.push({ text: 'Rend bleeds ' + mob.name + ' for ' + session.rendDmg + '.' });
    }

    // Fireball burn (v0.11.0).
    if (session.burnTicks > 0) {
      session.mobHp -= session.burnDmg;
      session.burnTicks -= 1;
      lines.push({ text: mob.name + ' burns for ' + session.burnDmg + '.' });
    }

    // Arcane Missiles channel (v0.11.0).
    if (session.channelTicks > 0) {
      const cd = randInt(rng, session.channelMin, session.channelMax);
      session.mobHp -= cd;
      session.channelTicks -= 1;
      lines.push({ text: 'Arcane Missiles hit ' + mob.name + ' for ' + cd + '.' });
    }

    if (session.mobHp <= 0) {
      session.over = true;
      session.result = 'victory';
      lines.push({ text: mob.name + ' is slain!', cls: 'log-good' });
      return lines;
    }

    // Mob phase: rooted / stunned / missed / hits.
    if (session.rootTicks > 0) {
      session.rootTicks -= 1;
      lines.push({ text: mob.name + ' is rooted in place!' });
    } else if (session.stunTicks > 0) {
      session.stunTicks -= 1;
      lines.push({ text: mob.name + ' is stunned!' });
    } else if (session.missTicks > 0 && rng() < session.missPct) {
      lines.push({ text: mob.name + ' attacks wildly and misses!' });
    } else {
      const md = mobDamage(session, mob, player, rng);
      session.playerHp -= md;
      lines.push({ text: mob.name + ' strikes you for ' + md + '.', cls: 'log-bad' });
      // Frost Armor Rank 2 (v0.18.0): the chilling frost may slow the attacker.
      if (session.frostSlowChance > 0 && rng() < session.frostSlowChance) {
        session.slowPct = Math.max(session.slowPct, session.frostSlowPct);
        session.slowTicks = Math.max(session.slowTicks, session.frostSlowTicks);
        lines.push({
          text: 'The chilling frost slows ' + mob.name + '’s attacks!',
          cls: 'log-good'
        });
      }
      // Equipped items may wear down from the blow.
      const worn = wearEquipped(player, rng, session.itemOf);
      worn.forEach(function (w) {
        if (w.current === 0 || w.current <= Math.ceil(w.item.dura / 3)) {
          lines.push({
            text: w.current === 0
              ? 'Your ' + w.item.name + ' breaks!'
              : 'Your ' + w.item.name + ' is worn down (' + w.current + '/' + w.item.dura + ').',
            cls: 'log-bad'
          });
        }
      });
      if (session.playerHp <= 0) {
        session.over = true;
        session.result = 'defeat';
        lines.push({ text: 'You are badly wounded and retreat…' });
        return lines;
      }
    }

    // Tick down timed effects.
    if (session.shoutTicks > 0 && --session.shoutTicks === 0) session.shoutPct = 0;
    if (session.slowTicks > 0 && --session.slowTicks === 0) session.slowPct = 0;
    if (session.missTicks > 0) session.missTicks -= 1;
    if (session.demoralTicks > 0 && --session.demoralTicks === 0) session.demoralPct = 0;

    if (session.tick >= CONFIG.maxRounds) {
      session.over = true;
      session.result = 'withdraw';
      lines.push({ text: 'The ' + mob.name + ' proves too strong; you withdraw.' });
    }
    return lines;
  }

  // Can the player use this skill right now (resource + one-time limits)?
  // Spells carry `manaCost` and spend the player's mana pool; warrior skills
  // carry `rageCost` and spend the session's rage.
  function canUseSkill(session, skill, player) {
    if (session.over) return false;
    if (skill.manaCost) {
      if (!player || (player.mana || 0) < skill.manaCost) return false;
    } else if (session.rage < (skill.rageCost || 0)) {
      return false;
    }
    const eff = skill.effect || {};
    if (eff.type === 'charge' && session.chargeUsed) return false;
    if (eff.type === 'sunder' && session.sunderStacks >= (eff.maxStacks || 3)) return false;
    return true;
  }

  // Applies a skill immediately (spends rage). Returns [{ text, cls }] lines,
  // or null if the skill cannot be used.
  function useSkill(session, skill, mob, player, rng) {
    if (!canUseSkill(session, skill, player)) return null;
    const eff = skill.effect || {};
    const known = ['damage', 'rend', 'charge', 'thunderclap', 'hamstring', 'buff',
      'sunder', 'demoralize', 'fireball', 'frostbolt', 'fireblast', 'frostnova',
      'frostarmor', 'arcane-missiles'];
    if (known.indexOf(eff.type) === -1) return null;
    if (skill.manaCost) player.mana -= skill.manaCost;
    else session.rage -= skill.rageCost || 0;
    const lines = [];

    switch (eff.type) {
      case 'damage': {
        const d = playerDamage(session, player, rng, eff.mult || 1);
        session.mobHp -= d;
        lines.push({ text: 'You use ' + skill.name + ' — ' + mob.name + ' takes ' + d + ' damage!', cls: 'log-good' });
        break;
      }
      case 'rend':
        session.rendTicks = eff.ticks;
        session.rendDmg = eff.dmgPerTick;
        lines.push({ text: 'You apply Rend to ' + mob.name + '.' });
        break;
      case 'charge': {
        session.chargeUsed = true;
        const d = playerDamage(session, player, rng, eff.mult || 1);
        session.mobHp -= d;
        session.stunTicks += eff.stunTicks || 1;
        session.rage = Math.min(CONFIG.rageMax, session.rage + (eff.rageGain || 0));
        lines.push({ text: 'You charge ' + mob.name + ' for ' + d + ' damage — it is stunned!', cls: 'log-good' });
        break;
      }
      case 'thunderclap': {
        const d = playerDamage(session, player, rng, eff.mult || 1);
        session.mobHp -= d;
        session.slowPct = eff.slowPct;
        session.slowTicks = eff.ticks;
        lines.push({ text: 'Thunder Clap hits ' + mob.name + ' for ' + d + ' — its attacks are slowed!', cls: 'log-good' });
        break;
      }
      case 'hamstring': {
        const d = playerDamage(session, player, rng, eff.mult || 1);
        session.mobHp -= d;
        session.missPct = eff.missPct;
        session.missTicks = eff.ticks;
        lines.push({ text: 'You hamstring ' + mob.name + ' for ' + d + ' damage!', cls: 'log-good' });
        break;
      }
      case 'buff':
        session.shoutPct = eff.dmgPct;
        session.shoutTicks = eff.ticks;
        lines.push({ text: 'You shout — your attacks are empowered!' });
        break;
      case 'sunder':
        session.sunderStacks += 1;
        session.sunderPct = session.sunderStacks * (eff.dmgPctPerStack || 0.2);
        lines.push({ text: 'You sunder ' + mob.name + '’s armor (×' + session.sunderStacks + ').', cls: 'log-good' });
        break;
      case 'demoralize':
        session.demoralPct = eff.dmgPct;
        session.demoralTicks = eff.ticks;
        lines.push({ text: 'You demoralize ' + mob.name + ' — its attacks are weakened!' });
        break;
      case 'fireball': {
        const d = randInt(rng, eff.dmgMin, eff.dmgMax);
        session.mobHp -= d;
        session.burnTicks = eff.burnTicks;
        session.burnDmg = eff.burnPerTick;
        lines.push({
          text: 'You cast ' + skill.name + ' — ' + mob.name + ' takes ' + d +
            ' fire damage and ignites!', cls: 'log-good'
        });
        break;
      }
      case 'frostbolt': {
        const d = randInt(rng, eff.dmgMin, eff.dmgMax);
        session.mobHp -= d;
        session.slowPct = eff.slowPct;
        session.slowTicks = eff.ticks;
        lines.push({
          text: 'You cast ' + skill.name + ' — ' + mob.name + ' takes ' + d +
            ' frost damage and is slowed!', cls: 'log-good'
        });
        break;
      }
      case 'fireblast': {
        const d = randInt(rng, eff.dmgMin, eff.dmgMax);
        session.mobHp -= d;
        lines.push({
          text: 'You blast ' + mob.name + ' with fire for ' + d + ' damage!',
          cls: 'log-good'
        });
        break;
      }
      case 'frostnova': {
        const d = randInt(rng, eff.dmgMin, eff.dmgMax);
        session.mobHp -= d;
        session.rootTicks = eff.rootTicks;
        lines.push({
          text: 'Frost Nova engulfs ' + mob.name + ' for ' + d +
            ' damage — it is rooted in place!', cls: 'log-good'
        });
        break;
      }
      case 'frostarmor':
        session.armorBonus = eff.armor;
        if (eff.procSlowChance) {
          // Rank 2 (v0.18.0): attackers may be chilled by the frost.
          session.frostSlowChance = eff.procSlowChance;
          session.frostSlowPct = eff.procSlowPct;
          session.frostSlowTicks = eff.procSlowTicks;
        }
        lines.push({
          text: 'Frost armor surrounds you (+' + eff.armor +
            ' armor for the duration of the battle).'
        });
        break;
      case 'arcane-missiles':
        session.channelTicks = eff.ticks;
        session.channelMin = eff.dmgMin;
        session.channelMax = eff.dmgMax;
        lines.push({ text: 'You unleash Arcane Missiles!' });
        break;
      default:
        return null;
    }

    if (session.mobHp <= 0) {
      session.over = true;
      session.result = 'victory';
      lines.push({ text: mob.name + ' is slain!', cls: 'log-good' });
    }
    return lines;
  }

  // ----- Loot -----
  // Returns { items: [{ key, count }], money } (copper).
  function rollLoot(mob, rng) {
    const items = [];
    for (const entry of mob.loot || []) {
      if (rng() < entry.chance) {
        const count = randInt(rng, entry.min, entry.max);
        if (count > 0) items.push({ key: entry.item, count: count });
      }
    }
    const drop = mob.moneyDrop || [0, 0];
    const money = Math.floor(randInt(rng, drop[0], drop[1]) * CONFIG.mobMoneyMult);
    return { items: items, money: money };
  }

  // ----- XP / leveling -----
  // Mutates player { level, xp, hp, mana }; returns number of levels gained.
  // Level-up restores HP to the new maximum (and mana, for mages).
  function applyXp(player, amount) {
    player.xp += amount;
    let gained = 0;
    while (player.xp >= xpNeeded(player.level)) {
      player.xp -= xpNeeded(player.level);
      player.level += 1;
      gained += 1;
    }
    if (gained > 0) {
      player.hp = maxHp(player.level);
      if (player.class === 'mage') player.mana = manaMax(player);
    }
    return gained;
  }

  // ----- Quests -----
  function questKey(type, target) {
    return type + ':' + target;
  }

  function objectiveCount(o) {
    return typeof o.count === 'number' ? o.count : 1;
  }

  function isQuestReady(quest, progress) {
    return (quest.objectives || []).every(function (o) {
      return (progress[questKey(o.type, o.target)] || 0) >= objectiveCount(o);
    });
  }

  // ----- Equipment & vendors -----
  // These mutate player { money, inventory, equipment, durability }.
  // itemOf is an injected key→item lookup (see docs/spec.md §5).

  function stackLimit(item) {
    return item && item.maxcount ? item.maxcount : 99;
  }

  // Add items to the inventory (initializing durability for new gear).
  // Returns the number actually added (stack caps apply).
  function grantItems(player, key, count, itemOf) {
    const item = itemOf ? itemOf(key) : null;
    const limit = stackLimit(item);
    const have = player.inventory[key] || 0;
    const added = Math.min(count, Math.max(0, limit - have));
    if (added > 0) player.inventory[key] = have + added;
    if (item && item.dura && player.durability[key] === undefined) {
      player.durability[key] = item.dura;
    }
    return added;
  }

  // Remove `count` of an item from the inventory. Returns how many removed.
  function removeItems(player, key, count) {
    const have = player.inventory[key] || 0;
    const removed = Math.min(count, have);
    if (removed > 0) {
      if (have - removed <= 0) delete player.inventory[key];
      else player.inventory[key] = have - removed;
    }
    return removed;
  }

  // Buy one of `item` from a vendor. Returns { ok, reason?, cost? }.
  function buyItem(player, item, itemOf) {
    if (!item || typeof item.cost !== 'number') return { ok: false, reason: 'not for sale' };
    if (player.money < item.cost) return { ok: false, reason: 'not enough money' };
    const limit = stackLimit(item);
    if ((player.inventory[item.key] || 0) >= limit) {
      return { ok: false, reason: 'your pack is full of these' };
    }
    player.money -= item.cost;
    grantItems(player, item.key, 1, itemOf || function () { return item; });
    return { ok: true, cost: item.cost };
  }

  // Normalize a vendor shop entry (v0.23.0). Entries are either legacy
  // plain strings (key, one unit at the global item.cost) or objects
  // { key, price?, count? }: `price` overrides the global cost for this
  // vendor, and `count` > 1 models foreverwiki's pack deals ("Xc for N"
  // buys N units at once). Returns { key, price, count } with price null
  // when the entry carries no explicit price, or null if out of range.
  function shopEntryOf(npc, idx) {
    const e = npc && npc.shop ? npc.shop[idx] : null;
    if (!e) return null;
    if (typeof e === 'string') return { key: e, price: null, count: 1 };
    return {
      key: e.key,
      price: typeof e.price === 'number' ? e.price : null,
      count: typeof e.count === 'number' && e.count > 0 ? e.count : 1
    };
  }

  // Buy one shop entry (single item or pack deal) from a vendor. Packs are
  // all-or-nothing: refused unless the full count is affordable AND the pack
  // has room for every unit (no partial fills). Returns
  // { ok, reason?, cost?, count? }.
  function buyShopEntry(player, npc, idx, itemOf) {
    const e = shopEntryOf(npc, idx);
    if (!e) return { ok: false, reason: 'not for sale' };
    const item = itemOf ? itemOf(e.key) : null;
    if (!item) return { ok: false, reason: 'not for sale' };
    const price = e.price !== null ? e.price : item.cost;
    if (typeof price !== 'number') return { ok: false, reason: 'not for sale' };
    if (player.money < price) return { ok: false, reason: 'not enough money' };
    const room = stackLimit(item) - (player.inventory[item.key] || 0);
    if (room <= 0) return { ok: false, reason: 'your pack is full of these' };
    if (room < e.count) return { ok: false, reason: 'not enough pack room' };
    player.money -= price;
    grantItems(player, e.key, e.count, itemOf);
    return { ok: true, cost: price, count: e.count };
  }

  // Sell one of an inventory item back to a vendor. Equipped items must be
  // unequipped first. Returns { ok, reason?, proceeds? }.
  function sellItem(player, key, itemOf) {
    if ((player.inventory[key] || 0) <= 0) return { ok: false, reason: 'you have none' };
    const item = itemOf ? itemOf(key) : null;
    if (!item || typeof item.sellprice !== 'number') {
      return { ok: false, reason: 'vendors do not buy that' };
    }
    // Unequip if currently worn, so we don't sell equipped gear.
    if (player.equipment) {
      Object.keys(player.equipment).forEach(function (slot) {
        if (player.equipment[slot] === key) player.equipment[slot] = null;
      });
    }
    removeItems(player, key, 1);
    if (player.durability[key] !== undefined && !isWorn(player, key)) {
      delete player.durability[key];
    }
    player.money += item.sellprice;
    return { ok: true, proceeds: item.sellprice };
  }

  // Is this item key still equipped somewhere?
  function isWorn(player, key) {
    if (!player.equipment) return false;
    return Object.keys(player.equipment).some(function (slot) {
      return player.equipment[slot] === key;
    });
  }

  // Equip an inventory item. Swaps out whatever occupies the slot.
  // Returns { ok, reason?, replaced? (old item key) }.
  function equipItem(player, key, itemOf) {
    const item = itemOf ? itemOf(key) : null;
    if (!item || !item.slot) return { ok: false, reason: 'that cannot be worn' };
    if ((player.inventory[key] || 0) <= 0) return { ok: false, reason: 'you have none' };
    const req = item.reqLevel || 1;
    if (player.level < req) {
      return { ok: false, reason: 'requires level ' + req };
    }
    let replaced = null;
    const oldKey = player.equipment[item.slot];
    if (oldKey && oldKey !== key) {
      // Old item goes back to the pack; new item leaves it for the slot.
      player.inventory[oldKey] = (player.inventory[oldKey] || 0) + 1;
      replaced = oldKey;
    }
    removeItems(player, key, 1);
    player.equipment[item.slot] = key;
    if (item.dura && player.durability[key] === undefined) {
      player.durability[key] = item.dura;
    }
    return { ok: true, replaced: replaced };
  }

  // Unequip a slot back into the inventory.
  function unequipItem(player, slot) {
    const key = player.equipment && player.equipment[slot];
    if (!key) return { ok: false, reason: 'nothing equipped' };
    player.equipment[slot] = null;
    player.inventory[key] = (player.inventory[key] || 0) + 1;
    return { ok: true, key: key };
  }

  // Total copper to repair everything damaged (owned items only).
  function repairCost(player, itemOf) {
    let cost = 0;
    Object.keys(player.durability || {}).forEach(function (key) {
      const item = itemOf ? itemOf(key) : null;
      if (!item || !item.dura) return;
      const worn = isWorn(player, key);
      const inPack = (player.inventory[key] || 0) > 0;
      if (!worn && !inPack) return; // durability of items we no longer own
      const cur = player.durability[key];
      if (cur < item.dura) cost += (item.dura - cur) * CONFIG.repairCostPerPoint;
    });
    return cost;
  }

  // Repair all owned damaged items. Returns { ok, reason?, cost?, repaired? }.
  function repairAll(player, itemOf) {
    const cost = repairCost(player, itemOf);
    if (cost === 0) return { ok: false, reason: 'nothing to repair' };
    if (player.money < cost) return { ok: false, reason: 'not enough money' };
    player.money -= cost;
    const repaired = [];
    Object.keys(player.durability || {}).forEach(function (key) {
      const item = itemOf ? itemOf(key) : null;
      if (!item || !item.dura) return;
      if (!isWorn(player, key) && (player.inventory[key] || 0) <= 0) return;
      if (player.durability[key] < item.dura) {
        player.durability[key] = item.dura;
        repaired.push(key);
      }
    });
    return { ok: true, cost: cost, repaired: repaired };
  }

  // ----- Mining -----
  // Node state ({ charges, readyAt }) lives in state.nodes; the UI owns it.
  // A swing rolls loot immediately; depleting the last charge starts the
  // respawn timer and grants +1 mining skill (once per depletion, capped).

  // Bring node state up to date: if the respawn time has passed, restore
  // full charges. Mutates nodeState.
  function refreshNode(node, nodeState, now) {
    if (nodeState.readyAt && now >= nodeState.readyAt) {
      nodeState.charges = node.charges;
      nodeState.readyAt = 0;
    }
  }

  // Requirements to swing at a node: Mining learned, tool in pack, skill ok.
  function canMine(player, node) {
    const skill = player.professions ? player.professions.mining : null;
    if (typeof skill !== 'number') {
      return { ok: false, reason: 'you have not learned Mining' };
    }
    if ((player.inventory[CONFIG.mineToolKey] || 0) <= 0) {
      return { ok: false, reason: 'you need a Mining Pick' };
    }
    if (skill < (node.skillReq || 0)) {
      return { ok: false, reason: 'requires Mining skill ' + node.skillReq };
    }
    return { ok: true };
  }

  // One swing at a node. Mutates player inventory-facing state via the
  // returned loot (the UI grants items) and nodeState { charges, readyAt }.
  // Returns { ok, reason?, loot?, depleted?, skillGained?, chargesLeft? }.
  function mineNode(player, node, nodeState, rng, now) {
    const chk = canMine(player, node);
    if (!chk.ok) return chk;
    refreshNode(node, nodeState, now);
    if (nodeState.readyAt && now < nodeState.readyAt) {
      return { ok: false, reason: 'the deposit is depleted' };
    }
    // Loot per swing — same shape as mob loot rolls.
    const loot = [];
    for (const entry of node.loot || []) {
      if (rng() < entry.chance) {
        const count = randInt(rng, entry.min, entry.max);
        if (count > 0) loot.push({ key: entry.item, count: count });
      }
    }
    // Spend one charge; depletion sets the respawn timer + skill gain.
    let depleted = false;
    if (nodeState.charges > 0) nodeState.charges -= 1;
    if (nodeState.charges <= 0) {
      depleted = true;
      nodeState.charges = 0;
      nodeState.readyAt = now + (node.respawnSec || 0) * 1000;
    }
    let skillGained = 0;
    if (depleted && player.professions.mining < CONFIG.miningSkillCap) {
      player.professions.mining += 1;
      skillGained = 1;
    }
    return {
      ok: true,
      loot: loot,
      depleted: depleted,
      skillGained: skillGained,
      chargesLeft: nodeState.charges
    };
  }

  // ----- Gathering (v0.29.0) -----
  // Quest-object nodes (cacti, dropped picks, weapon piles): the same
  // charge/respawn machinery as mining nodes, but ungated — no profession,
  // tool, or skill check — and no mining skill gain. A node with
  // respawnSec 0 is a unique object: once depleted it stays gone.
  function gatherNode(player, node, nodeState, rng, now) {
    refreshNode(node, nodeState, now);
    if (nodeState.readyAt && now < nodeState.readyAt) {
      return { ok: false, reason: 'it has not respawned yet' };
    }
    if (nodeState.charges <= 0) {
      return { ok: false, reason: 'nothing left here' };
    }
    // Loot per gather — same shape as the mining rolls.
    const loot = [];
    for (const entry of node.loot || []) {
      if (rng() < entry.chance) {
        const count = randInt(rng, entry.min, entry.max);
        if (count > 0) loot.push({ key: entry.item, count: count });
      }
    }
    // Spend one charge; depletion sets the respawn timer (unique objects
    // with respawnSec 0 never come back).
    let depleted = false;
    nodeState.charges -= 1;
    if (nodeState.charges <= 0) {
      depleted = true;
      nodeState.charges = 0;
      nodeState.readyAt = node.respawnSec > 0
        ? now + node.respawnSec * 1000
        : 0;
    }
    return {
      ok: true,
      loot: loot,
      depleted: depleted,
      chargesLeft: nodeState.charges
    };
  }

  // ----- Mob populations (v0.19.0) -----
  // Each mob type has a live population (mob.spawnCount, from the spawn-point
  // counts forevermastery publishes). State ({ remaining, readyAt }) lives in
  // state.mobs keyed by wowheadId; the UI owns it, same as node states.
  // Killing a mob spends one spawn; emptying the type starts a respawn timer
  // (CONFIG.mobRespawnSec), after which the full population returns.

  // Effective population for display/gating: { remaining, readyInMs }.
  // Pure — a passed readyAt is reported as fully respawned without mutating.
  function mobPopulation(mob, mobState, now) {
    if (!mobState || !mobState.readyAt) {
      const remaining = mobState ? mobState.remaining : mob.spawnCount;
      return { remaining: remaining, readyInMs: 0 };
    }
    if (now >= mobState.readyAt) {
      return { remaining: mob.spawnCount, readyInMs: 0 };
    }
    return { remaining: 0, readyInMs: mobState.readyAt - now };
  }

  // Record a kill: decrement the population, creating state lazily at full.
  // Returns true if this kill emptied the type (UI logs the respawn notice).
  // The caller must persist state.mobs afterwards.
  function killMob(mob, mobStateBag, now) {
    let st = mobStateBag[mob.wowheadId];
    if (!st) {
      st = mobStateBag[mob.wowheadId] = { remaining: mob.spawnCount, readyAt: 0 };
    }
    // A passed respawn timer means the type is back at full population.
    if (st.readyAt && now >= st.readyAt) {
      st.remaining = mob.spawnCount;
      st.readyAt = 0;
    }
    st.remaining = Math.max(0, st.remaining - 1);
    if (st.remaining <= 0) {
      st.remaining = 0;
      st.readyAt = now + CONFIG.mobRespawnSec * 1000;
      return true;
    }
    return false;
  }

  // Learn a profession from its trainer. learnCost 0 = free.
  function learnProfession(player, prof) {
    if (!prof || !prof.id) return { ok: false, reason: 'unknown profession' };
    if (!player.professions) player.professions = {};
    if (typeof player.professions[prof.id] === 'number') {
      return { ok: false, reason: 'already learned' };
    }
    const cost = prof.learnCost || 0;
    if (player.money < cost) return { ok: false, reason: 'not enough money' };
    player.money -= cost;
    player.professions[prof.id] = 0;
    return { ok: true, cost: cost };
  }

  // Read a profession book (e.g. "Mining for Dummies"). Consumes one copy;
  // teaches the profession if not yet learned, then raises the skill by
  // item.use.skillGain, capped at the profession's skillCap (default: the
  // mining cap). `profOf` resolves a profession id to its data entry.
  // Returns { ok, reason?, taught?, skillGained?, capped? }.
  function useProfessionBook(player, item, profOf) {
    const use = item && item.use;
    if (!use || !use.prof) return { ok: false, reason: 'not usable' };
    const prof = profOf ? profOf(use.prof) : null;
    if (!prof) return { ok: false, reason: use.prof + ' is not available' };
    if ((player.inventory[item.key] || 0) <= 0) {
      return { ok: false, reason: 'you do not have one' };
    }
    if (!player.professions) player.professions = {};
    const learned = typeof player.professions[use.prof] === 'number';
    const cap = typeof prof.skillCap === 'number' ? prof.skillCap : CONFIG.miningSkillCap;
    const cur = learned ? player.professions[use.prof] : 0;
    if (cur >= cap) {
      return { ok: false, reason: prof.name + ' skill is already at its maximum' };
    }
    removeItems(player, item.key, 1);
    if (!learned) player.professions[use.prof] = 0;
    const before = player.professions[use.prof];
    player.professions[use.prof] = Math.min(cap, before + (use.skillGain || 0));
    const gained = player.professions[use.prof] - before;
    return {
      ok: true,
      taught: !learned,
      skillGained: gained,
      capped: before + (use.skillGain || 0) > cap
    };
  }

  // ----- Passive regen, food & drink (v0.10.0, mana in v0.11.0) -----

  // One tick of out-of-combat recovery: passive regen (a flat % of max HP,
  // minimum 1), any active feeding buff (item heal spread over time, paid
  // out in whole HP via a fractional accumulator), and — for mages — passive
  // mana regen plus any active drink buff (same accumulator pattern, paid
  // into the mana pool). Mutates player.hp / player.feed / player.mana /
  // player.drink. The absolute `until` timestamps make buffs survive reloads
  // — an expired buff pays out its remainder on the next tick.
  // Returns { healed, feedDone, manaRestored, drinkDone }.
  // Callers must guard: OOC only (no combat).
  function regenTick(player, now) {
    now = now || Date.now();
    const max = maxHp(player.level);
    const mMax = manaMax(player);
    let healed = 0;
    let feedDone = false;
    let manaRestored = 0;
    let drinkDone = false;

    if (player.feed) {
      const f = player.feed;
      if (now >= f.until) {
        // Buff ran out (maybe while the game was closed) — pay the remainder.
        const rest = Math.min(f.hpLeft, max - player.hp);
        if (rest > 0) {
          player.hp += rest;
          healed += rest;
        }
        player.feed = null;
        feedDone = true;
      } else {
        f.frac += f.perSec;
        let amt = Math.floor(f.frac);
        f.frac -= amt;
        amt = Math.min(amt, f.hpLeft, max - player.hp);
        if (amt > 0) {
          player.hp += amt;
          f.hpLeft -= amt;
          healed += amt;
        }
      }
    }

    if (player.drink && mMax > 0) {
      const d = player.drink;
      if (now >= d.until) {
        // Buff ran out — pay the remainder into the mana pool.
        const rest = Math.min(d.manaLeft, mMax - (player.mana || 0));
        if (rest > 0) {
          player.mana = (player.mana || 0) + rest;
          manaRestored += rest;
        }
        player.drink = null;
        drinkDone = true;
      } else {
        d.frac += d.perSec;
        let amt = Math.floor(d.frac);
        d.frac -= amt;
        amt = Math.min(amt, d.manaLeft, mMax - (player.mana || 0));
        if (amt > 0) {
          player.mana = (player.mana || 0) + amt;
          d.manaLeft -= amt;
          manaRestored += amt;
        }
      }
    }

    // Passive regen stacks with feeding and only runs below max.
    if (player.hp < max) {
      const amt = Math.min(
        Math.max(CONFIG.regenMinPerTick, Math.floor(max * CONFIG.regenPctPerSec)),
        max - player.hp
      );
      player.hp += amt;
      healed += amt;
    }

    // Passive mana regen (mages only), mirroring the HP curve. No in-combat
    // regen: once a fight starts, the pool you brought is the pool you have.
    if (mMax > 0 && (player.mana || 0) < mMax) {
      const amt = Math.min(
        Math.max(CONFIG.manaRegenMinPerTick, Math.floor(mMax * CONFIG.manaRegenPctPerSec)),
        mMax - (player.mana || 0)
      );
      player.mana = (player.mana || 0) + amt;
      manaRestored += amt;
    }

    return {
      healed: healed,
      feedDone: feedDone,
      manaRestored: manaRestored,
      drinkDone: drinkDone
    };
  }

  // Consume one item with a food `use` effect ({ hp, sec }): WoW-style heal
  // over time. Refuses at full health or below the item's level requirement
  // (v0.23.0); replaces any active feeding buff.
  // Returns { ok, reason?, replaced? }.
  function useFood(player, item, now) {
    now = now || Date.now();
    const use = item && item.use;
    if (!use || typeof use.hp !== 'number') return { ok: false, reason: 'not food' };
    if (typeof item.reqLevel === 'number' && player.level < item.reqLevel) {
      return { ok: false, reason: 'requires level ' + item.reqLevel };
    }
    if ((player.inventory[item.key] || 0) <= 0) {
      return { ok: false, reason: 'you do not have one' };
    }
    if (player.hp >= maxHp(player.level)) {
      return { ok: false, reason: 'you are already at full health' };
    }
    const replaced = !!player.feed;
    removeItems(player, item.key, 1);
    player.feed = {
      perSec: use.hp / use.sec,
      hpLeft: use.hp,
      frac: 0,
      until: now + use.sec * 1000
    };
    return { ok: true, replaced: replaced };
  }

  // Consume one item with a mana `use` effect ({ mana, sec }): the drink
  // counterpart of useFood (v0.11.0). Mages only — every other class has no
  // mana pool to fill (see TODO.md for the Classic-unrestricted variant).
  // Refuses at full mana or below the item's level requirement (v0.23.0);
  // replaces any active drink buff.
  // Returns { ok, reason?, replaced? }.
  function useDrink(player, item, now) {
    now = now || Date.now();
    const use = item && item.use;
    if (!use || typeof use.mana !== 'number') return { ok: false, reason: 'not a drink' };
    if (player.class !== 'mage') {
      return { ok: false, reason: 'only mages can drink for mana' };
    }
    if (typeof item.reqLevel === 'number' && player.level < item.reqLevel) {
      return { ok: false, reason: 'requires level ' + item.reqLevel };
    }
    if ((player.inventory[item.key] || 0) <= 0) {
      return { ok: false, reason: 'you do not have one' };
    }
    const mMax = manaMax(player);
    if ((player.mana || 0) >= mMax) {
      return { ok: false, reason: 'you are already at full mana' };
    }
    const replaced = !!player.drink;
    removeItems(player, item.key, 1);
    player.drink = {
      perSec: use.mana / use.sec,
      manaLeft: use.mana,
      frac: 0,
      until: now + use.sec * 1000
    };
    return { ok: true, replaced: replaced };
  }

  return {
    CONFIG: CONFIG,
    randInt: randInt,
    maxHp: maxHp,
    maxMana: maxMana,
    manaMax: manaMax,
    xpNeeded: xpNeeded,
    mobHealth: mobHealth,
    mobXp: mobXp,
    createCombat: createCombat,
    combatTick: combatTick,
    useSkill: useSkill,
    canUseSkill: canUseSkill,
    rollLoot: rollLoot,
    applyXp: applyXp,
    questXp: questXp,
    questKey: questKey,
    isQuestReady: isQuestReady,
    weaponDps: weaponDps,
    totalArmor: totalArmor,
    armorMitigation: armorMitigation,
    wearEquipped: wearEquipped,
    grantItems: grantItems,
    removeItems: removeItems,
    buyItem: buyItem,
    shopEntryOf: shopEntryOf,
    buyShopEntry: buyShopEntry,
    sellItem: sellItem,
    equipItem: equipItem,
    unequipItem: unequipItem,
    isWorn: isWorn,
    repairCost: repairCost,
    repairAll: repairAll,
    refreshNode: refreshNode,
    canMine: canMine,
    mineNode: mineNode,
    gatherNode: gatherNode,
    mobPopulation: mobPopulation,
    killMob: killMob,
    learnProfession: learnProfession,
    useProfessionBook: useProfessionBook,
    regenTick: regenTick,
    useFood: useFood,
    useDrink: useDrink
  };
})();