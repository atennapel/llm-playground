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
    grayXpFactor: 0.25
  };

  function randInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  // ----- Derived stats (from level / mob data) -----

  function maxHp(level) {
    return CONFIG.baseHp + CONFIG.hpPerLevel * (level - 1);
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
    return xp;
  }

  // ----- Combat (tick-based session) -----
  // Combat is resolved one tick at a time so the player can spend Rage on
  // skills between blows. createCombat() sets up the session; combatTick()
  // advances one round; useSkill() applies an immediate skill. The UI drives
  // the loop (see ui.js) — these functions stay pure/DOM-free.

  function createCombat(mob, player) {
    return {
      mobHp: mobHealth(mob),
      playerHp: player.hp,
      rage: 0,
      tick: 0,
      over: false,
      result: null, // 'victory' | 'defeat' | 'withdraw'
      // debuffs on the mob
      rendTicks: 0, rendDmg: 0,
      stunTicks: 0,
      slowPct: 0, slowTicks: 0,
      missPct: 0, missTicks: 0,
      demoralPct: 0, demoralTicks: 0,
      sunderStacks: 0, sunderPct: 0,
      chargeUsed: false,
      // buffs on the player
      shoutPct: 0, shoutTicks: 0
    };
  }

  function playerDamage(session, player, rng, mult) {
    let d = CONFIG.dmgBase + CONFIG.dmgPerLevel * player.level + randInt(rng, 0, CONFIG.dmgRoll);
    d = d * (1 + session.shoutPct) * (1 + session.sunderPct) * (mult || 1);
    return Math.max(1, Math.round(d));
  }

  function mobDamage(session, mob, rng) {
    let d = CONFIG.mobDmgBase + mob.maxLevel + randInt(rng, 0, CONFIG.mobDmgRoll);
    const reduction = Math.min(CONFIG.maxSlowReduction, session.slowPct + session.demoralPct);
    d = d * (1 - reduction);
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

    if (session.mobHp <= 0) {
      session.over = true;
      session.result = 'victory';
      lines.push({ text: mob.name + ' is slain!', cls: 'log-good' });
      return lines;
    }

    // Mob phase: stunned / missed / hits.
    if (session.stunTicks > 0) {
      session.stunTicks -= 1;
      lines.push({ text: mob.name + ' is stunned!' });
    } else if (session.missTicks > 0 && rng() < session.missPct) {
      lines.push({ text: mob.name + ' attacks wildly and misses!' });
    } else {
      const md = mobDamage(session, mob, rng);
      session.playerHp -= md;
      lines.push({ text: mob.name + ' strikes you for ' + md + '.', cls: 'log-bad' });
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

  // Can the player use this skill right now (rage + one-time limits)?
  function canUseSkill(session, skill) {
    if (session.over) return false;
    if (session.rage < (skill.rageCost || 0)) return false;
    const eff = skill.effect || {};
    if (eff.type === 'charge' && session.chargeUsed) return false;
    if (eff.type === 'sunder' && session.sunderStacks >= (eff.maxStacks || 3)) return false;
    return true;
  }

  // Applies a skill immediately (spends rage). Returns [{ text, cls }] lines,
  // or null if the skill cannot be used.
  function useSkill(session, skill, mob, player, rng) {
    if (!canUseSkill(session, skill)) return null;
    const eff = skill.effect || {};
    const known = ['damage', 'rend', 'charge', 'thunderclap', 'hamstring', 'buff', 'sunder', 'demoralize'];
    if (known.indexOf(eff.type) === -1) return null;
    session.rage -= skill.rageCost || 0;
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
    const money = randInt(rng, drop[0], drop[1]);
    return { items: items, money: money };
  }

  // ----- XP / leveling -----
  // Mutates player { level, xp, hp }; returns number of levels gained.
  // Level-up restores HP to the new maximum.
  function applyXp(player, amount) {
    player.xp += amount;
    let gained = 0;
    while (player.xp >= xpNeeded(player.level)) {
      player.xp -= xpNeeded(player.level);
      player.level += 1;
      gained += 1;
    }
    if (gained > 0) player.hp = maxHp(player.level);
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

  return {
    CONFIG: CONFIG,
    randInt: randInt,
    maxHp: maxHp,
    xpNeeded: xpNeeded,
    mobHealth: mobHealth,
    mobXp: mobXp,
    createCombat: createCombat,
    combatTick: combatTick,
    useSkill: useSkill,
    canUseSkill: canUseSkill,
    rollLoot: rollLoot,
    applyXp: applyXp,
    questKey: questKey,
    isQuestReady: isQuestReady
  };
})();