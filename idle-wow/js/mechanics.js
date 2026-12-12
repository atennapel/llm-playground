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
    maxRounds: 12,        // after 12 rounds the player withdraws (defeat)
    defeatHpFrac: 0.25,   // retreat sets HP to 25% of max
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

  // ----- Combat -----
  // player: { level, hp }. Returns a result object with a round-by-round log.
  function fight(mob, player, rng) {
    const log = [];
    let mobHp = mobHealth(mob);
    let playerHp = player.hp;
    const pDmg = CONFIG.dmgBase + CONFIG.dmgPerLevel * player.level;
    const mDmg = CONFIG.mobDmgBase + mob.maxLevel;
    let victory = false;
    let died = false;

    for (let r = 1; r <= CONFIG.maxRounds; r++) {
      const pd = pDmg + randInt(rng, 0, CONFIG.dmgRoll);
      mobHp -= pd;
      if (mobHp <= 0) {
        victory = true;
        log.push('You strike ' + mob.name + ' for ' + pd + ' — it is slain!');
        break;
      }
      log.push('You strike ' + mob.name + ' for ' + pd + '.');

      const md = mDmg + randInt(rng, 0, CONFIG.mobDmgRoll);
      playerHp -= md;
      if (playerHp <= 0) {
        died = true;
        log.push(mob.name + ' strikes you for ' + md + ' — you fall!');
        break;
      }
      log.push(mob.name + ' strikes you for ' + md + '.');
    }

    if (!victory && !died) {
      log.push('The ' + mob.name + ' proves too strong; you withdraw.');
    } else if (died) {
      log.push('You are badly wounded and retreat…');
    }

    return {
      victory: victory,
      died: died,
      playerHp: Math.max(0, playerHp),
      mobHp: Math.max(0, mobHp),
      log: log
    };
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
    fight: fight,
    rollLoot: rollLoot,
    applyXp: applyXp,
    questKey: questKey,
    isQuestReady: isQuestReady
  };
})();