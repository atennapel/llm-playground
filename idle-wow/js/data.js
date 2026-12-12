// data.js — loads the static game data (extracted from wowhead.com/forever).
// The game never calls Wowhead at runtime; see docs/spec.md §3.
window.GameData = (function () {
  let data = null;

  async function load() {
    if (data) return data;
    let resp;
    try {
      // ?v= cache-buster so a new release is picked up immediately.
      resp = await fetch('data/northshire-abbey.json?v=' +
        encodeURIComponent(window.GAME_VERSION || 'dev'));
    } catch (e) {
      throw new Error(
        'Could not load data/northshire-abbey.json (opened via file://?). ' +
        'Serve this directory over HTTP (e.g. `python3 -m http.server`).'
      );
    }
    if (!resp.ok) throw new Error('Failed to load data file: HTTP ' + resp.status);
    const json = await resp.json();
    if (!json || !json.location || !Array.isArray(json.npcs)) {
      throw new Error('Data file failed validation.');
    }
    if (!Array.isArray(json.classes) || !Array.isArray(json.skills)) {
      throw new Error('Data file is outdated (missing classes/skills).');
    }
    if (json.nodes && !Array.isArray(json.nodes)) {
      throw new Error('Data file is outdated (invalid nodes).');
    }
    data = json;
    return data;
  }

  // Convenience lookups (available after load()).
  function npcById(id) {
    return data && data.npcs.find(function (n) { return n.wowheadId === id; });
  }

  function mobById(id) {
    return data && data.mobs.find(function (m) { return m.wowheadId === id; });
  }

  function questById(id) {
    return data && data.quests.find(function (q) { return q.id === id; });
  }

  function itemByKey(key) {
    return data && data.items.find(function (i) { return i.key === key; });
  }

  function skillById(id) {
    return data && (data.skills || []).find(function (s) { return s.id === id; });
  }

  function nodeByKey(key) {
    return data && (data.nodes || []).find(function (n) { return n.key === key; });
  }

  function professionById(id) {
    return data && (data.professions || []).find(function (p) { return p.id === id; });
  }

  function skillsForClass(classId) {
    return data ? (data.skills || []).filter(function (s) { return s.class === classId; }) : [];
  }

  function classById(id) {
    return data && (data.classes || []).find(function (c) { return c.id === id; });
  }

  return {
    load: load,
    npcById: npcById,
    mobById: mobById,
    questById: questById,
    itemByKey: itemByKey,
    skillById: skillById,
    skillsForClass: skillsForClass,
    classById: classById,
    nodeByKey: nodeByKey,
    professionById: professionById
  };
})();