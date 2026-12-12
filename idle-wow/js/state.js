// state.js — player state, save/load (localStorage), reset.
// Derived stats (max HP, XP curve) live in mechanics.js; this module only
// stores and persists raw values. See docs/spec.md §6.5.
window.GameState = (function () {
  const SAVE_KEY = 'idlewow.save.v1';
  const SAVE_VERSION = 1;

  function newState() {
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      player: {
        level: 1,
        xp: 0,
        hp: 100, // maxHp(1); kept in sync by mechanics.applyXp / rest
        money: 0, // copper
        inventory: {}, // item key -> count
        location: 'northshire-abbey'
      },
      quests: {}, // quest id (string) -> { state: 'active'|'ready', progress: { 'kill:6': 3 } }
      completedQuests: [],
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
    return parsed;
  }

  function isValid(s) {
    return (
      s &&
      s.version === SAVE_VERSION &&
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

  return {
    SAVE_KEY: SAVE_KEY,
    newState: newState,
    save: save,
    load: load,
    reset: reset
  };
})();