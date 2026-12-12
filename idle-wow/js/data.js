// data.js — loads the static game data (extracted from wowhead.com/forever).
// The game never calls Wowhead at runtime; see docs/spec.md §3.
window.GameData = (function () {
  let data = null;

  async function load() {
    if (data) return data;
    let resp;
    try {
      resp = await fetch('data/northshire-abbey.json');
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

  return { load: load, npcById: npcById, mobById: mobById, questById: questById, itemByKey: itemByKey };
})();