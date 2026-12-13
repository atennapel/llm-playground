// data.js — loads the static game data (extracted from wowhead.com/forever).
// The game never calls Wowhead at runtime; see docs/spec.md §3.
//
// Multi-location layout: the base file (northshire-abbey.json) carries the
// globals (classes/skills/professions) plus its own location content; each
// additional location file (e.g. goldshire.json) carries location/npcs/mobs/
// items/quests/nodes only. Everything is merged into one flat dataset; the
// entries are tagged with their source location so the UI can filter.
window.GameData = (function () {
  let data = null;

  // Location files, in load order. The first entry is the base file and the
  // only one that must carry classes/skills/professions.
  const FILES = [
    'data/northshire-abbey.json',
    'data/goldshire.json',
    'data/valley-of-trials.json',
    'data/senjin-village.json'
  ];

  async function fetchJson(path) {
    let resp;
    try {
      // ?v= cache-buster so a new release is picked up immediately.
      resp = await fetch(path + '?v=' +
        encodeURIComponent(window.GAME_VERSION || 'dev'));
    } catch (e) {
      throw new Error(
        'Could not load ' + path + ' (opened via file://?). ' +
        'Serve this directory over HTTP (e.g. `python3 -m http.server`).'
      );
    }
    if (!resp.ok) throw new Error('Failed to load ' + path + ': HTTP ' + resp.status);
    return resp.json();
  }

  function validate(json, path, isBase) {
    if (!json || !json.location || !Array.isArray(json.npcs)) {
      throw new Error(path + ' failed validation.');
    }
    if (isBase && (!Array.isArray(json.classes) || !Array.isArray(json.skills))) {
      throw new Error(path + ' is outdated (missing classes/skills).');
    }
    if (json.nodes && !Array.isArray(json.nodes)) {
      throw new Error(path + ' is outdated (invalid nodes).');
    }
  }

  // Tag every per-location entry with the location it came from. wowheadIds
  // are globally unique, so the flat lookups below stay unambiguous.
  function tag(entries, locId) {
    (entries || []).forEach(function (e) { e.location = locId; });
    return entries || [];
  }

  async function load() {
    if (data) return data;
    const merged = {
      version: 0,
      source: null,
      locations: [],   // ordered location objects (id/name/zone/...)
      npcs: [], mobs: [], items: [], quests: [], nodes: [],
      classes: [], races: [], skills: [], professions: []
    };
    for (let i = 0; i < FILES.length; i++) {
      const path = FILES[i];
      const json = await fetchJson(path);
      validate(json, path, i === 0);
      if (i === 0) {
        merged.version = json.version;
        merged.source = json.source;
        merged.classes = json.classes || [];
        merged.races = json.races || [];
        merged.skills = json.skills || [];
        merged.professions = json.professions || [];
      }
      const locId = json.location.id;
      if (!merged.locations.some(function (l) { return l.id === locId; })) {
        merged.locations.push(json.location);
      }
      tag(json.npcs, locId).forEach(function (n) { merged.npcs.push(n); });
      tag(json.mobs, locId).forEach(function (m) { merged.mobs.push(m); });
      tag(json.items, locId).forEach(function (it) { merged.items.push(it); });
      tag(json.quests, locId).forEach(function (q) { merged.quests.push(q); });
      tag(json.nodes, locId).forEach(function (n) { merged.nodes.push(n); });
    }
    data = merged;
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

  // By foreverwiki/wowhead object id — used by `use` quest objectives
  // (v0.33.0), whose targets are object ids, not node keys.
  function nodeByWowheadId(id) {
    return data && (data.nodes || []).find(function (n) { return n.wowheadId === id; });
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

  function raceById(id) {
    return data && (data.races || []).find(function (r) { return r.id === id; });
  }

  function locationById(id) {
    return data && data.locations.find(function (l) { return l.id === id; });
  }

  // Per-location views for the UI.
  function npcsAt(locId) {
    return data ? data.npcs.filter(function (n) { return n.location === locId; }) : [];
  }

  function mobsAt(locId) {
    return data ? data.mobs.filter(function (m) { return m.location === locId; }) : [];
  }

  function nodesAt(locId) {
    return data ? data.nodes.filter(function (n) { return n.location === locId; }) : [];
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
    raceById: raceById,
    nodeByKey: nodeByKey,
    nodeByWowheadId: nodeByWowheadId,
    professionById: professionById,
    locationById: locationById,
    npcsAt: npcsAt,
    mobsAt: mobsAt,
    nodesAt: nodesAt
  };
})();