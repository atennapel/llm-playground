// state.js — player state, save/load (localStorage), character roster.
// Derived stats (max HP, XP curve) live in mechanics.js; this module only
// stores and persists raw values. See docs/spec.md §6.5 and §6.7.
// Roster model (v0.14.0): every completed character lives in the roster
// array under ROSTER_KEY (keyed by player.id); the active character is also
// mirrored to SAVE_KEY so a plain load() keeps working unchanged.
window.GameState = (function () {
  const SAVE_KEY = 'idlewow.save.v1';
  const ROSTER_KEY = 'idlewow.chars.v1';
  const SAVE_VERSION = 3;

  // Equipment slots (items in data/northshire-abbey.json map into these).
  const EQUIP_SLOTS = ['weapon', 'shield', 'chest', 'waist', 'legs', 'feet', 'wrists', 'hands', 'back'];

  function newEquipment() {
    const eq = {};
    EQUIP_SLOTS.forEach(function (s) { eq[s] = null; });
    return eq;
  }

  function newCharacterId() {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function newState() {
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      player: {
        id: newCharacterId(), // roster identity (v0.14.0); backfilled by migrate()
        name: '', // typed at character creation
        gender: null, // 'male' | 'female'
        level: 1,
        xp: 0,
        hp: 100, // maxHp(1); kept in sync by mechanics.applyXp / regenTick
        feed: null, // active food buff { perSec, hpLeft, frac, until } | null (v0.10.0)
        mana: 0, // mages only (v0.11.0); kept in sync by applyXp / regenTick / useSkill
        drink: null, // active drink buff { perSec, manaLeft, frac, until } | null (v0.11.0)
        money: 0, // copper
        reputation: {}, // faction key -> standing points (v0.16.0); quest turn-ins award these
        inventory: {}, // item key -> count (unequipped items only)
        equipment: newEquipment(), // slot -> item key | null
        durability: {}, // item key -> current durability (items with dura only)
        location: 'northshire-abbey', // overwritten at creation from the race's startingLocation (v0.20.0)
        class: null, // 'warrior' — chosen on first play; null = unclassed
        race: null, // 'human' or 'orc' — chosen at creation (v0.9.0); null = unchosen
        skills: [], // skill ids (starting skills added when class is chosen)
        professions: { mining: null } // null = not learned; number = skill level
      },
      quests: {}, // quest id (string) -> { state: 'active'|'ready', progress: { 'kill:6': 3 } }
      completedQuests: [],
      nodes: {}, // node key -> { charges: remaining swings, readyAt: ts|0 } (missing = fresh)
      mobs: {}, // mob wowheadId -> { remaining: live spawns, readyAt: ts|0 } (missing = full population)
      stats: { kills: 0, defeats: 0 }
    };
  }

  function save(state) {
    try {
      state.savedAt = Date.now();
      state.version = SAVE_VERSION;
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      // Storage unavailable (private mode / quota) — game keeps playing unsaved.
      console.warn('idle-wow: save failed', e);
    }
    // Mirror completed characters into the roster (v0.14.0). Characters
    // still in creation (no class) are not listed.
    if (state.player && state.player.id && state.player.class) {
      upsertRoster(state);
    }
  }

  function load() {
    let raw;
    try {
      raw = localStorage.getItem(SAVE_KEY);
    } catch (e) {
      return null;
    }
    if (!raw) return null;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return null;
    }
    if (!isValid(parsed)) {
      // Save from another version or corrupt — ignore, start fresh.
      return null;
    }
    migrate(parsed);
    return parsed;
  }

  // Fill in fields added after a save was first created. Older saves stay on
  // disk until the next save() stamps the current SAVE_VERSION.
  function migrate(s) {
    if (typeof s.player.class === 'undefined') s.player.class = null;
    if (!Array.isArray(s.player.skills)) s.player.skills = [];
    if (typeof s.player.name === 'undefined') s.player.name = '';
    if (typeof s.player.gender === 'undefined') s.player.gender = null;
    // v2: equipment + durability.
    if (!s.player.equipment || typeof s.player.equipment !== 'object') {
      s.player.equipment = newEquipment();
    }
    EQUIP_SLOTS.forEach(function (slot) {
      if (typeof s.player.equipment[slot] === 'undefined') s.player.equipment[slot] = null;
    });
    if (!s.player.durability || typeof s.player.durability !== 'object') {
      s.player.durability = {};
    }
    // v3: professions + ore node states.
    if (!s.player.professions || typeof s.player.professions !== 'object') {
      s.player.professions = { mining: null };
    }
    if (typeof s.player.professions.mining === 'undefined') {
      s.player.professions.mining = null;
    }
    if (!s.nodes || typeof s.nodes !== 'object') s.nodes = {};
    // Location field added after v3 saves (multi-location update, v0.8.0):
    // old saves resume at the abbey. No SAVE_VERSION bump — backfilled here.
    if (typeof s.player.location === 'undefined') s.player.location = 'northshire-abbey';
    // Race field added in v0.9.0: existing characters are Human (the only
    // playable race). No SAVE_VERSION bump — backfilled here.
    if (typeof s.player.race === 'undefined') s.player.race = 'human';
    // Feed buff added in v0.10.0 (passive regen + food). No SAVE_VERSION
    // bump — old saves simply start without an active buff.
    if (typeof s.player.feed === 'undefined') s.player.feed = null;
    // Mana + drink buff added in v0.11.0 (Mage class). No SAVE_VERSION bump —
    // existing (warrior) characters simply carry an empty mana pool.
    if (typeof s.player.mana !== 'number') s.player.mana = 0;
    if (typeof s.player.drink === 'undefined') s.player.drink = null;
    // Reputation added in v0.16.0 (quest rewards). No SAVE_VERSION bump —
    // old saves simply start with no standing anywhere.
    if (!s.player.reputation || typeof s.player.reputation !== 'object') {
      s.player.reputation = {};
    }
    // Mob populations added in v0.19.0. No SAVE_VERSION bump — old saves
    // simply start with every mob type at full population.
    if (!s.mobs || typeof s.mobs !== 'object') s.mobs = {};
    // Roster identity added in v0.14.0 (character switcher). Old saves get a
    // fresh id on first load; the roster itself is seeded by the UI at boot.
    if (!s.player.id) s.player.id = newCharacterId();
    s.version = SAVE_VERSION;
  }

  function isValid(s) {
    return (
      s &&
      s.version >= 1 &&
      s.version <= SAVE_VERSION &&
      s.player &&
      typeof s.player.level === 'number' &&
      typeof s.player.hp === 'number' &&
      s.player.inventory &&
      typeof s.player.inventory === 'object' &&
      s.quests &&
      typeof s.quests === 'object' &&
      Array.isArray(s.completedQuests)
    );
  }

  function reset() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (e) {
      /* ignore */
    }
  }

  // ---------- Character roster (v0.14.0) ----------

  // The roster holds one full save object per completed character, newest
  // first by savedAt. Corrupt or partial entries are dropped, never thrown.
  function loadRoster() {
    let raw;
    try {
      raw = localStorage.getItem(ROSTER_KEY);
    } catch (e) {
      return [];
    }
    if (!raw) return [];
    let list;
    try {
      list = JSON.parse(raw);
    } catch (e) {
      return [];
    }
    if (!Array.isArray(list)) return [];
    return list.filter(function (s) {
      return s && s.player && s.player.id && s.player.class && isValid(s);
    });
  }

  function saveRoster(list) {
    try {
      localStorage.setItem(ROSTER_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('idle-wow: roster save failed', e);
    }
  }

  // Insert or replace a character (matched by player.id), newest first.
  function upsertRoster(st) {
    if (!st || !st.player || !st.player.id) return;
    const list = loadRoster().filter(function (s) { return s.player.id !== st.player.id; });
    list.unshift(st);
    saveRoster(list);
  }

  function removeFromRoster(id) {
    saveRoster(loadRoster().filter(function (s) { return s.player.id !== id; }));
  }

  function rosterById(id) {
    return loadRoster().find(function (s) { return s.player.id === id; }) || null;
  }

  return {
    SAVE_KEY: SAVE_KEY,
    ROSTER_KEY: ROSTER_KEY,
    newState: newState,
    save: save,
    load: load,
    reset: reset,
    loadRoster: loadRoster,
    upsertRoster: upsertRoster,
    removeFromRoster: removeFromRoster,
    rosterById: rosterById
  };
})();