// ui.js — rendering + event wiring for all views. Re-renders from state.
// Combat is a tick-based session driven by timers (see docs/spec.md §2):
// the player can spend Rage on skills between blows. Respects
// prefers-reduced-motion (CSS animations only; ticks still run).
(function () {
  const $ = function (sel) { return document.querySelector(sel); };

  let DATA = null;
  let state = null;
  let view = 'location';        // location | npc | questlog | inventory | shop
  let currentNpcId = null;
  let currentShopId = null;     // vendor whose wares we're browsing
  let pendingTurnIn = null;     // quest id awaiting a reward choice
  let logEntries = [];          // { text, cls }

  // Character creation (fresh save or migrated unclassed save).
  let pickedClass = null;
  let pickedRace = null;

  // Tick-based combat session (null when not in combat).
  let combat = null;            // { mob, session, timer, fast, finished }

  const RNG = Math.random;

  // ---------- Helpers ----------

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtMoney(copper) {
    const g = Math.floor(copper / 10000);
    const s = Math.floor((copper % 10000) / 100);
    const c = copper % 100;
    const parts = [];
    if (g) parts.push(g + 'g');
    if (s) parts.push(s + 's');
    if (c || parts.length === 0) parts.push(c + 'c');
    return parts.join(' ');
  }

  // Faction data key -> display name ("stormwind" -> "Stormwind"). Most
  // keys are single words, so capitalizing is enough (v0.16.0); the Durotar
  // tribe's real name is "Darkspear Trolls" (foreverwiki faction page), so
  // it gets an explicit override (v0.25.0).
  const FACTION_NAMES = { darkspear: 'Darkspear Trolls' };
  function factionName(key) {
    if (FACTION_NAMES[key]) return FACTION_NAMES[key];
    return key.charAt(0).toUpperCase() + key.slice(1);
  }

  // Wowhead icon as an <img> (paths are local assets, see data JSON).
  // ?v= cache-buster keeps icons fresh across releases (bump with version).
  function iconImg(path, alt, cls) {
    if (!path) return '';
    return '<img class="icon' + (cls ? ' ' + cls : '') + '" src="' +
      esc(path) + '?v=' + encodeURIComponent(window.GAME_VERSION || 'dev') +
      '" alt="' + esc(alt || '') + '" loading="lazy">';
  }

  // Compact stat line for equipment rows: "5–8 dmg · 2.17 dps · 30/30 dura"
  function itemStatsLine(item, duraCur) {
    const bits = [];
    if (item.dmgMin != null && item.dmgMax != null) {
      bits.push(item.dmgMin + '–' + item.dmgMax + ' dmg');
    }
    if (item.dps != null) bits.push(item.dps.toFixed(2) + ' dps');
    if (item.armor != null) bits.push(item.armor + ' armor');
    if (item.speed != null) bits.push(item.speed.toFixed(1) + ' spd');
    if (item.dura != null) {
      const cur = duraCur == null ? item.dura : duraCur;
      bits.push('<span class="' + (cur <= 0 ? 'dura-broken' : cur <= item.dura / 3 ? 'dura-low' : '') +
        '">' + cur + '/' + item.dura + '</span>');
    }
    if (item.reqLevel) bits.push('Lv ' + item.reqLevel);
    return bits.join(' · ');
  }

  // WoW-style difficulty ("con") of a mob vs. the player, from its max level:
  // green = mob at or below player level, yellow = 1–2 levels above,
  // red = 3+ levels above.
  const DIFF_LABEL = { green: 'Easy', yellow: 'Normal', red: 'Dangerous' };

  function mobDifficulty(mob, playerLevel) {
    const delta = mob.maxLevel - playerLevel;
    if (delta >= 3) return 'red';
    if (delta >= 1) return 'yellow';
    return 'green';
  }

  function log(text, cls) {
    logEntries.push({ text: text, cls: cls || '' });
    if (logEntries.length > 100) logEntries = logEntries.slice(-100);
  }

  function save() { GameState.save(state); }

  // The location object the player currently stands in (multi-location data).
  function currentLocation() {
    return GameData.locationById(state.player.location) || DATA.locations[0];
  }

  // ---------- Rendering ----------

  function renderHeader() {
    const p = state.player;
    const cls = p.class ? GameData.classById(p.class) : null;
    const playerEl = $('#hdr-player');
    if (cls && p.name) {
      const race = p.race ? GameData.raceById(p.race) : null;
      playerEl.innerHTML = iconImg(cls.icon, cls.name) + ' ' +
        esc(p.name) + ' (' + (race ? esc(race.name) + ' ' : '') + esc(cls.name) + ')';
      playerEl.classList.remove('hidden');
    } else {
      playerEl.classList.add('hidden');
    }
    $('#hdr-location').textContent = '— ' + currentLocation().name;
    // Player frame (v0.12.0): level circle + HP / XP / mana unit-frame bars.
    $('#hdr-level').textContent = p.level;
    const maxHp = Mechanics.maxHp(p.level);
    const hpFrac = Math.max(0, Math.min(1, p.hp / maxHp));
    $('#hdr-hp-fill').style.width = (hpFrac * 100) + '%';
    setMeterAria($('#hdr-hp'), p.hp, maxHp);
    // Label after the numbers (v0.12.1); buff suffix stays last.
    let hpText = p.hp + '/' + maxHp + ' HP';
    if (p.feed) hpText += ' (+' + (Math.round(p.feed.perSec * 10) / 10) + '/s)';
    $('#hdr-hp').textContent = hpText;
    // Mana bar (v0.11.0 readout, v0.12.0 bar): mages only.
    const manaBar = $('#hdr-mana-bar');
    const manaMax = Mechanics.manaMax(p);
    if (manaMax > 0) {
      const manaFrac = Math.max(0, Math.min(1, (p.mana || 0) / manaMax));
      $('#hdr-mana-fill').style.width = (manaFrac * 100) + '%';
      setMeterAria($('#hdr-mana'), p.mana || 0, manaMax);
      let manaText = (p.mana || 0) + '/' + manaMax + ' Mana';
      if (p.drink) manaText += ' (+' + (Math.round(p.drink.perSec * 10) / 10) + '/s)';
      $('#hdr-mana').textContent = manaText;
      manaBar.classList.remove('hidden');
    } else {
      manaBar.classList.add('hidden');
    }
    const xpNeed = Mechanics.xpNeeded(p.level);
    const xpFrac = Math.max(0, Math.min(1, p.xp / xpNeed));
    $('#hdr-xp-fill').style.width = (xpFrac * 100) + '%';
    setMeterAria($('#hdr-xp'), p.xp, xpNeed);
    $('#hdr-xp').textContent = p.xp + '/' + xpNeed + ' XP';
    $('#hdr-money').textContent = fmtMoney(p.money);
  }

  // Keep role="meter" values in sync (the bar div wraps the text span).
  function setMeterAria(textEl, value, max) {
    const bar = textEl.parentElement;
    bar.setAttribute('aria-valuenow', value);
    bar.setAttribute('aria-valuemax', max);
  }

  function showView(name) {
    view = name;
    pendingTurnIn = null;
    ['location', 'npc', 'questlog', 'inventory', 'shop'].forEach(function (v) {
      $('#view-' + v).classList.toggle('hidden', v !== name);
    });
    render();
  }

  function render() {
    renderHeader();
    if (view === 'location') renderLocation();
    else if (view === 'npc') renderNpc();
    else if (view === 'questlog') renderQuestLog();
    else if (view === 'inventory') renderInventory();
    else if (view === 'shop') renderShop();
    renderLog();
  }

  function renderLocation() {
    const loc = currentLocation();
    $('#loc-description').textContent = loc.description;

    // Location picture (data-driven; hidden when a location has none).
    const fig = $('#loc-picture');
    if (fig) {
      const img = fig.querySelector('img');
      const cap = fig.querySelector('figcaption');
      if (loc.picture) {
        img.src = loc.picture + '?v=' + encodeURIComponent(window.GAME_VERSION || 'dev');
        img.alt = loc.name + ', ' + loc.zone;
        if (cap) cap.textContent = loc.pictureCaption || (loc.name + ', ' + loc.zone);
        fig.classList.remove('hidden');
      } else {
        fig.classList.add('hidden');
      }
    }

    // People (quest-state icon in front of the name — see questIconFor()).
    const npcList = $('#npc-list');
    npcList.innerHTML = GameData.npcsAt(loc.id).map(function (n) {
      const icon = questIconFor(n);
      const iconHtml = icon
        ? '<span class="quest-icon" role="img" aria-label="' + esc(icon.tip) +
          '" title="' + esc(icon.tip) + '">' + questMarkSvg(icon.mark, icon.color) + '</span>'
        : '';
      const title = n.title ? ' <span class="entity-meta">&lt;' + esc(n.title) + '&gt;</span>' : '';
      return '<li>' + iconHtml + '<span class="entity-name">' + esc(n.name) + title + '</span>' +
        '<button data-action="talk" data-id="' + n.wowheadId + '">Talk</button></li>';
    }).join('');

    // Creatures and ore deposits — see renderMobs()/renderNodes() below;
    // refreshed every second by the init ticker so respawn countdowns stay live.
    renderMobs();
    renderNodes();

    // Exits — unlocked exits are Travel buttons; locked ones stay disabled.
    const exits = $('#exits');
    exits.innerHTML = 'Exits: ' + loc.exits.map(function (x) {
      if (x.unlocked) {
        return '<button data-action="travel" data-id="' + esc(x.to) + '">' + esc(x.name) + '</button>';
      }
      return '<button disabled>' + esc(x.name) + ' (locked)</button>';
    }).join(' ');
  }

  // Depletion wording: unique spawns (spawnCount 1, e.g. Garrick Padfoot)
  // read differently from packs ("No Kobold Vermin remain here").
  function mobDepletedMsg(mob) {
    if (mob.spawnCount === 1) {
      return mob.name + ' is gone — ' + mob.name + ' returns in ~' +
        Mechanics.CONFIG.mobRespawnSec + 's.';
    }
    return 'No ' + mob.name + ' remain here — they return in ~' +
      Mechanics.CONFIG.mobRespawnSec + 's.';
  }

  // One row per mob type: level, HP, live population left (or the respawn
  // countdown once the type is depleted). The Fight button is disabled while
  // no spawns remain. Sorted by level; names colored by difficulty.
  function renderMobs() {
    const list = $('#mob-list');
    if (!list) return;
    const now = Date.now();
    list.innerHTML = GameData.mobsAt(state.player.location).slice().sort(function (a, b) {
      return (a.minLevel - b.minLevel) || (a.maxLevel - b.maxLevel) ||
        a.name.localeCompare(b.name);
    }).map(function (m) {
      const lv = m.minLevel === m.maxLevel ? ('Lv ' + m.maxLevel) : ('Lv ' + m.minLevel + '–' + m.maxLevel);
      const react = m.react === 'neutral' ? ' <span class="entity-meta">(neutral)</span>' : '';
      const diff = mobDifficulty(m, state.player.level);
      const pop = Mechanics.mobPopulation(m, state.mobs[m.wowheadId], now);
      let meta, action;
      if (pop.readyInMs > 0) {
        meta = '<span class="entity-meta node-spent">respawns in ' +
          Math.ceil(pop.readyInMs / 1000) + 's</span>';
        action = '<button disabled title="' + esc(mobDepletedMsg(mob)) + '">Fight</button>';
      } else {
        meta = '<span class="entity-meta">' + lv + ' · HP ' + Mechanics.mobHealth(m) +
          ' · ' + pop.remaining + '/' + m.spawnCount + ' here</span>';
        action = '<button data-action="fight" data-id="' + m.wowheadId + '">Fight</button>';
      }
      return '<li><span class="entity-name"><span class="mob-' + diff +
        '" title="Difficulty: ' + DIFF_LABEL[diff] + '">' + esc(m.name) + '</span>' +
        react + '</span>' + meta + action + '</li>';
    }).join('');
  }

  // One row per mining node: charges left (or respawn countdown), skill
  // requirement, and a Mine button gated by Mechanics.canMine().
  function renderNodes() {
    const list = $('#node-list');
    if (!list) return;
    const nodes = GameData.nodesAt(state.player.location);
    if (!nodes.length) {
      list.innerHTML = '<li class="quest-locked">Nothing to mine or gather here. (Yet.)</li>';
      return;
    }
    const now = Date.now();
    list.innerHTML = nodes.map(function (n) {
      // Effective view state — computed, not mutated (mining/gathering
      // mutates on click).
      const st = state.nodes[n.key];
      let charges = n.charges;
      let readyInMs = 0;
      if (st) {
        if (st.readyAt && now >= st.readyAt) {
          charges = n.charges; // respawned, not yet touched
        } else if (st.readyAt) {
          charges = 0;
          readyInMs = st.readyAt - now;
        } else {
          charges = st.charges;
        }
      }
      const gather = !!n.gather;
      if (n.useQuest) {
        // One-shot quest object (v0.33.0): e.g. the three Attack Plans in
        // Kolkar Crag. "Use" is enabled only while an active quest still
        // wants this object; once used it is destroyed for good.
        const consumed = !!(st && st.charges <= 0);
        const wanted = useNeedFor(n.wowheadId) > 0;
        const useMeta = '<span class="entity-meta">Quest object · Kolkar Crag</span>';
        let useAction;
        if (consumed) {
          useAction = '<button disabled>Destroyed</button>';
        } else if (wanted) {
          useAction = '<button data-action="use" data-node="' + esc(n.key) + '">Use</button>';
        } else {
          useAction = '<button disabled title="No quest needs this — yet.">Leave it</button>';
        }
        return '<li><span class="entity-name">' + esc(n.name) + '</span>' +
          useMeta + useAction + '</li>';
      }
      const meta = readyInMs > 0
        ? '<span class="entity-meta node-spent">respawns in ' +
            Math.ceil(readyInMs / 1000) + 's</span>'
        : '<span class="entity-meta">' + charges + '/' + n.charges +
            ' charges' + (gather ? '' : ' · Mining ' + (n.skillReq || 0) + '+') + '</span>';
      let action;
      if (readyInMs > 0) {
        action = '<button disabled>Depleted</button>';
      } else if (gather) {
        action = charges > 0
          ? '<button data-action="gather" data-node="' + esc(n.key) + '">Gather</button>'
          : '<button disabled>Gone</button>';
      } else {
        const can = Mechanics.canMine(state.player, n);
        action = !can.ok
          ? '<button disabled title="' + esc(can.reason) + '">Mine</button>'
          : '<button data-action="mine" data-node="' + esc(n.key) + '">Mine</button>';
      }
      return '<li><span class="entity-name">' + esc(n.name) + '</span>' +
        meta + action + '</li>';
    }).join('');
  }

  function objectiveText(o) {
    const count = typeof o.count === 'number' ? o.count : 1;
    if (o.type === 'kill') {
      const mob = GameData.mobById(o.target);
      return { need: count, verb: 'Slay', name: mob ? mob.name : ('mob #' + o.target) };
    }
    if (o.type === 'collect') {
      const item = GameData.itemByKey(o.target);
      return { need: count, verb: 'Collect', name: item ? item.name : o.target };
    }
    if (o.type === 'use') {
      // Quest object (v0.33.0): target is the object's wowheadId.
      const node = GameData.nodeByWowheadId(o.target);
      return { need: count, verb: 'Destroy', name: node ? node.name : ('object #' + o.target) };
    }
    // talk
    const npc = GameData.npcById(o.target);
    return { need: count, verb: 'Speak with', name: npc ? npc.name : ('NPC #' + o.target) };
  }

  function questStatusLine(quest) {
    // Progress line for an active quest entry.
    const entry = state.quests[quest.id];
    const progress = entry ? entry.progress : {};
    return quest.objectives.map(function (o) {
      const t = objectiveText(o);
      const have = Math.min(progress[Mechanics.questKey(o.type, o.target)] || 0, t.need);
      const label = o.type === 'talk'
        ? t.verb + ' ' + t.name
        : t.verb + ' ' + t.need + ' × ' + t.name;
      return label + ' (' + have + '/' + t.need + ')';
    }).join('; ');
  }

  // ----- Quest-state icons (v0.13.0) -----
  // WoW-style ? / ! markers shown in front of NPCs in the People list.
  // First match wins (docs/TODO.md):
  //   1. yellow ? — a ready quest turns in at this NPC
  //   2. yellow ! — a quest can be accepted here
  //   3. gray  ?  — an active (not yet turned-in) quest is tied to this NPC
  //   4. gray  !  — a quest here is level-locked for the player
  //   5. nothing.
  // Quests blocked only by a prerequisite quest (reqQuest) get no icon.
  const QUEST_ICON_YELLOW = '#ffd23f';
  const QUEST_ICON_GRAY = '#9a9a9a';

  function questMarkSvg(mark, color) {
    if (mark === '!') {
      return '<svg class="quest-mark" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">' +
        '<path d="M6.3 1.2 L9.7 1.2 L9.05 9.8 L6.95 9.8 Z" fill="' + color + '"/>' +
        '<circle cx="8" cy="13.1" r="1.85" fill="' + color + '"/>' +
        '</svg>';
    }
    return '<svg class="quest-mark" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">' +
      '<path d="M4.5 5 C4.5 2.2 6.8 1 8.4 1 C10.4 1 12.3 2.3 12.3 4.6 ' +
      'C12.3 6.4 11.2 7.3 10.1 8 C9.3 8.5 9 9 9 9.8 L9 10.4 L6.6 10.4 ' +
      'L6.6 9.6 C6.6 8.2 7.3 7.4 8.3 6.8 C9.2 6.3 9.8 5.8 9.8 4.8 ' +
      'C9.8 3.8 9.2 3.2 8.3 3.2 C7.3 3.2 6.8 3.9 6.8 5 Z" fill="' + color + '"/>' +
      '<circle cx="7.8" cy="13.2" r="1.8" fill="' + color + '"/>' +
      '</svg>';
  }

  function questIconFor(npc) {
    const p = state.player;
    let turnInReady = false;
    let activeTied = false;
    for (const key in state.quests) {
      const q = GameData.questById(Number(key));
      if (!q || !q.implemented) continue;
      const entry = state.quests[key];
      if (q.turnIn === npc.wowheadId && Mechanics.isQuestReady(q, entry.progress)) {
        turnInReady = true;
      }
      if (q.giver === npc.wowheadId || q.turnIn === npc.wowheadId) activeTied = true;
    }
    let acceptOpen = false;
    let levelLocked = false;
    (npc.questIds || []).forEach(function (id) {
      const q = GameData.questById(id);
      if (!q || !q.implemented) return;
      if (state.quests[id] || state.completedQuests.indexOf(id) !== -1) return;
      if (q.reqLevel > p.level) { levelLocked = true; return; }
      if (q.reqQuest && state.completedQuests.indexOf(q.reqQuest) === -1) return;
      acceptOpen = true;
    });
    if (turnInReady) return { mark: '?', color: QUEST_ICON_YELLOW, tip: 'Has a quest to turn in' };
    if (acceptOpen) return { mark: '!', color: QUEST_ICON_YELLOW, tip: 'Has a quest available' };
    if (activeTied) return { mark: '?', color: QUEST_ICON_GRAY, tip: 'Has a quest in progress' };
    if (levelLocked) return { mark: '!', color: QUEST_ICON_GRAY, tip: 'Has a quest you are not yet level enough for' };
    return null;
  }

  function renderNpc() {
    const npc = GameData.npcById(currentNpcId);
    if (!npc) { showView('location'); return; }
    $('#npc-name').textContent = npc.name;
    $('#npc-title').textContent = npc.title ? '<' + npc.title + '>' : '';
    $('#npc-dialogue').textContent = '“' + npc.dialogue + '”';

    // Vendors get a "Browse wares" button.
    const shopWrap = $('#npc-shop-wrap');
    if (npc.shop && npc.shop.length) {
      shopWrap.classList.remove('hidden');
      shopWrap.querySelector('button').dataset.id = npc.wowheadId;
    } else {
      shopWrap.classList.add('hidden');
    }

    renderTraining(npc);
    renderProfessionTraining(npc);

    const quests = npc.questIds
      .map(function (id) { return GameData.questById(id); })
      .filter(function (q) { return q && q.implemented; });

    // Also list active quests that are turned in to this NPC (giver may differ).
    for (const key in state.quests) {
      const q = GameData.questById(Number(key));
      if (q && q.turnIn === npc.wowheadId && quests.indexOf(q) === -1) quests.push(q);
    }

    const list = $('#npc-quest-list');
    if (!quests.length) {
      list.innerHTML = '<li class="quest-locked">' + esc(npc.name) + ' has no quests for you (yet).</li>';
      return;
    }

    list.innerHTML = quests.map(function (q) {
      const entry = state.quests[q.id];
      const completed = state.completedQuests.indexOf(q.id) !== -1;
      if (completed) return '';

      if (entry) {
        const ready = Mechanics.isQuestReady(q, entry.progress);
        const turnHere = q.turnIn === npc.wowheadId;
        let action = '';
        if (ready && turnHere) {
          action = '<button data-action="turnin" data-quest="' + q.id + '">Turn In</button>';
        } else if (ready) {
          const who = GameData.npcById(q.turnIn);
          action = '<span class="quest-progress">Return to ' + esc(who ? who.name : '?') + '</span>';
        }
        return '<li>' +
          '<span class="quest-name">' + esc(q.name) + '</span> ' +
          '<span class="quest-level">(Lv ' + q.level + ')</span><br>' +
          '<span class="quest-progress">' + esc(questStatusLine(q)) + '</span> ' + action +
          '</li>';
      }

      // Available
      if (q.reqQuest && state.completedQuests.indexOf(q.reqQuest) === -1) {
        const pre = GameData.questById(q.reqQuest);
        return '<li><span class="quest-name">' + esc(q.name) + '</span> ' +
          '<span class="quest-level">(Lv ' + q.level + ')</span><br>' +
          '<span class="quest-summary">' + esc(q.summary) + '</span><br>' +
          '<span class="quest-locked">Requires: ' + esc(pre ? pre.name : '???') + '</span></li>';
      }
      if (q.reqLevel > state.player.level) {
        return '<li><span class="quest-name">' + esc(q.name) + '</span> ' +
          '<span class="quest-level">(Lv ' + q.level + ')</span><br>' +
          '<span class="quest-summary">' + esc(q.summary) + '</span><br>' +
          '<span class="quest-locked">Requires level ' + q.reqLevel + '</span></li>';
      }
      return '<li>' +
        '<span class="quest-name">' + esc(q.name) + '</span> ' +
        '<span class="quest-level">(Lv ' + q.level + ')</span><br>' +
        '<span class="quest-summary">' + esc(q.summary) + '</span><br>' +
        '<button data-action="accept" data-quest="' + q.id + '">Accept</button>' +
        '</li>';
    }).join('');
  }

  // Trainer shop: shown when the NPC trains the player's class.
  function renderTraining(npc) {
    const wrap = $('#npc-training-wrap');
    const p = state.player;
    if (!npc.trainsClass || npc.trainsClass !== p.class) {
      wrap.classList.add('hidden');
      return;
    }
    wrap.classList.remove('hidden');
    const skills = GameData.skillsForClass(npc.trainsClass)
      .slice()
      .sort(function (a, b) { return a.reqLevel - b.reqLevel; });

    // Rank upgrades (v0.18.0): learning a higher rank retires the lower one.
    // Map retired rank-1 ids → the rank-2 skill that replaced them.
    const superseded = {};
    skills.forEach(function (sk) {
      if (sk.replaces && p.skills.indexOf(sk.id) !== -1) superseded[sk.replaces] = sk;
    });

    $('#npc-skill-list').innerHTML = skills.map(function (s) {
      const learned = p.skills.indexOf(s.id) !== -1;
      const cost = s.priceCopper > 0 ? fmtMoney(s.priceCopper) : 'Free';
      // Spells (v0.11.0) cost mana; warrior skills cost rage.
      const resCost = s.manaCost ? s.manaCost + ' mana' : s.rageCost + ' rage';
      let action;
      if (learned) {
        action = '<span class="quest-done">✓ Learned</span>';
      } else if (superseded[s.id]) {
        action = '<span class="quest-done">✓ Replaced by ' +
          esc(superseded[s.id].name) + '</span>';
      } else if (s.reqLevel > p.level) {
        action = '<span class="quest-locked">Requires level ' + s.reqLevel + '</span>';
      } else {
        const afford = p.money >= s.priceCopper;
        action = '<button data-action="buyskill" data-skill="' + esc(s.id) + '"' +
          (afford ? '' : ' disabled') + '>Learn — ' + cost + '</button>';
      }
      return '<li>' +
        iconImg(s.icon, s.name, 'icon-skill') + ' ' +
        '<span class="quest-name">' + esc(s.name) + '</span> ' +
        '<span class="quest-level">(Lv ' + s.reqLevel + ' · ' + resCost + ')</span><br>' +
        '<span class="quest-summary">' + esc(s.desc) + '</span><br>' +
        action +
        '</li>';
    }).join('');
  }

  // Profession trainer (e.g. Kelsey Fargo — Mining): shown when the NPC
  // trains a profession, independent of the player's class.
  function renderProfessionTraining(npc) {
    const wrap = $('#npc-profession-wrap');
    if (!wrap) return;
    const prof = npc.trainsProfession
      ? GameData.professionById(npc.trainsProfession)
      : null;
    if (!prof) {
      wrap.classList.add('hidden');
      return;
    }
    wrap.classList.remove('hidden');
    const p = state.player;
    const learned = p.professions ? p.professions[prof.id] : null;
    const cost = prof.learnCost > 0 ? fmtMoney(prof.learnCost) : 'Free';
    let action;
    if (typeof learned === 'number') {
      action = '<span class="quest-done">✓ Learned — skill ' + learned + '/' +
        Mechanics.CONFIG.miningSkillCap + '</span>';
    } else {
      action = '<button data-action="learnprof" data-prof="' + esc(prof.id) +
        '">Learn ' + esc(prof.name) + ' — ' + cost + '</button>';
    }
    $('#npc-profession-list').innerHTML = '<li>' +
      iconImg(prof.icon, prof.name) + ' ' +
      '<span class="quest-name">' + esc(prof.name) + '</span><br>' +
      '<span class="quest-summary">' + esc(prof.desc) + '</span><br>' +
      action +
      '</li>';
  }

  function buySkill(skillId) {
    const npc = GameData.npcById(currentNpcId);
    const s = GameData.skillById(skillId);
    const p = state.player;
    if (!npc || !s || npc.trainsClass !== p.class) return;
    if (p.skills.indexOf(s.id) !== -1) return;
    if (s.reqLevel > p.level) return;
    if (p.money < s.priceCopper) return;
    p.money -= s.priceCopper;
    p.skills.push(s.id);
    // Rank upgrades (v0.18.0): a skill with `replaces` retires the lower rank
    // so the combat bar shows only the strongest version.
    if (s.replaces) {
      const i = p.skills.indexOf(s.replaces);
      if (i !== -1) p.skills.splice(i, 1);
    }
    log('Learned ' + s.name + '! (-' + fmtMoney(s.priceCopper) + ')', 'log-item');
    save();
    render();
  }

  function renderQuestLog() {
    const active = [];
    for (const key in state.quests) {
      const q = GameData.questById(Number(key));
      if (q) active.push(q);
    }
    const list = $('#questlog-active');
    list.innerHTML = active.length
      ? active.map(function (q) {
          const ready = Mechanics.isQuestReady(q, state.quests[q.id].progress);
          return '<li>' +
            '<span class="quest-name">' + esc(q.name) + '</span> ' +
            '<span class="quest-level">(Lv ' + q.level + ')</span> ' +
            (ready ? '<span class="quest-done">— COMPLETE!</span>' : '') + '<br>' +
            '<span class="quest-summary">' + esc(q.summary) + '</span><br>' +
            '<span class="quest-progress">' + esc(questStatusLine(q)) + '</span>' +
            '</li>';
        }).join('')
      : '<li class="quest-locked">No quests in progress. Talk to the locals.</li>';

    const done = state.completedQuests;
    const wrap = $('#questlog-completed-wrap');
    wrap.classList.toggle('hidden', done.length === 0);
    $('#questlog-completed-summary').textContent = 'Completed (' + done.length + ')';
    $('#questlog-completed').innerHTML = done.map(function (id) {
      const q = GameData.questById(id);
      return q ? '<li><span class="quest-name">' + esc(q.name) + '</span> <span class="quest-done">✓</span></li>' : '';
    }).join('');

    // Reputation (v0.16.0): only factions with standing above zero.
    const rep = state.player.reputation || {};
    const factions = Object.keys(rep).filter(function (f) { return rep[f] > 0; });
    $('#questlog-rep-wrap').classList.toggle('hidden', factions.length === 0);
    $('#questlog-rep').innerHTML = factions.map(function (f) {
      return '<li><span class="quest-name">' + esc(factionName(f)) + '</span> ' +
        '<span class="quest-progress">' + rep[f] + '</span></li>';
    }).join('');
  }

  function renderInventory() {
    const p = state.player;

    // Equipped: one row per worn slot, with durability + unequip.
    const eqList = $('#inventory-equipped');
    const wornRows = [];
    if (p.equipment) {
      Object.keys(p.equipment).forEach(function (slot) {
        const key = p.equipment[slot];
        if (!key) return;
        const item = GameData.itemByKey(key);
        if (!item) return;
        const dura = p.durability[key];
        wornRows.push('<li>' +
          iconImg(item.icon, item.name) + ' ' +
          '<span class="entity-name">' + esc(item.name) + '</span> ' +
          '<span class="entity-meta">[' + esc(slot) + ']</span><br>' +
          '<span class="entity-meta">' + itemStatsLine(item, dura) + '</span> ' +
          '<button data-action="unequip" data-slot="' + esc(slot) + '">Unequip</button>' +
          '</li>');
      });
    }
    eqList.innerHTML = wornRows.length
      ? wornRows.join('')
      : '<li class="quest-locked">Nothing equipped. Buy or loot gear, then equip it here.</li>';

    // Pack: sellable gear/junk/goods get actions; quest items are read-only.
    const entries = Object.keys(p.inventory).filter(function (k) {
      return p.inventory[k] > 0;
    });
    const list = $('#inventory-list');
    list.innerHTML = entries.length
      ? entries.map(function (key) {
          const item = GameData.itemByKey(key);
          const name = item ? item.name : key;
          const n = p.inventory[key];
          let meta = '';
          let actions = '';
          if (item && item.type === 'quest') {
            meta = ' <span class="entity-meta">[Quest]</span>';
            // Quest vouchers (v0.30.0): the one kind of quest item with an
            // action — using it accepts the quest it begins (e.g. the Valley
            // of Trials Gift Voucher → Welcome!).
            if (item.use && typeof item.use.quest === 'number') {
              const vq = GameData.questById(item.use.quest);
              meta += ' <span class="entity-meta">use: begins ' +
                esc(vq ? vq.name : 'a quest') + '</span>';
              actions += '<button data-action="useitem" data-key="' + esc(key) +
                '">Use</button>';
            }
          } else if (item) {
            const uprof = item.use && item.use.prof
              ? GameData.professionById(item.use.prof) : null;
            const isFood = !!(item.use && typeof item.use.hp === 'number');
            const isMana = !!(item.use && typeof item.use.mana === 'number');
            const bits = [];
            if (item.slot) bits.push(itemStatsLine(item, p.durability[key]));
            if (typeof item.sellprice === 'number') bits.push('sells for ' + fmtMoney(item.sellprice));
            if (item.use) {
              if (isFood) {
                bits.push('use: +' + item.use.hp + ' HP over ' + item.use.sec + 's');
              } else if (isMana) {
                bits.push('use: +' + item.use.mana + ' mana over ' + item.use.sec + 's');
              } else {
                bits.push(uprof
                  ? 'use: +' + item.use.skillGain + ' ' + uprof.name
                  : 'use: teaches ' + item.use.prof + ' (not available)');
              }
            }
            meta = bits.length ? ' <span class="entity-meta">' + bits.join(' · ') + '</span>' : '';
            if (item.slot) {
              const req = item.reqLevel || 1;
              const okLevel = p.level >= req;
              actions += '<button data-action="equip" data-key="' + esc(key) + '"' +
                (okLevel ? '' : ' disabled title="Requires level ' + req + '"') +
                '>Equip</button> ';
            }
            if (item.use) {
              // Usable now: profession books (trained prof), food, and mana
              // drinks (v0.11.0). Unknown-prof books stay disabled.
              const useOk = uprof || isFood || isMana;
              const useTitle = useOk ? '' : ' disabled title="' + esc(
                item.use.prof + ' is not available in this prototype'
              ) + '"';
              actions += '<button data-action="useitem" data-key="' + esc(key) + '"' +
                useTitle + '>Use</button> ';
            }
            if (typeof item.sellprice === 'number') {
              actions += '<button data-action="sellsimple" data-key="' + esc(key) + '">Sell — ' +
                fmtMoney(item.sellprice) + '</button>';
            }
          }
          return '<li>' +
            (item ? iconImg(item.icon, item.name) + ' ' : '') +
            '<span class="entity-name">' + esc(name) + meta + '</span>' +
            '<span class="entity-meta">×' + n + '</span> ' + actions +
            '</li>';
        }).join('')
      : '<li class="quest-locked">Your pack is empty.</li>';
  }

  function renderShop() {
    const npc = GameData.npcById(currentShopId);
    if (!npc) { showView('location'); return; }
    const p = state.player;
    $('#shop-title').textContent = npc.name + ' — Wares';

    // Repair (weaponmasters / armor vendors).
    const repairWrap = $('#shop-repair-wrap');
    if (npc.repairs) {
      repairWrap.classList.remove('hidden');
      const cost = Mechanics.repairCost(p, GameData.itemByKey);
      const btn = $('#shop-repair-btn');
      btn.textContent = cost > 0
        ? 'Repair all — ' + fmtMoney(cost)
        : 'Repair all — nothing to repair';
      btn.disabled = cost === 0 || p.money < cost;
    } else {
      repairWrap.classList.add('hidden');
    }

    // Buy list — vendor inventory. Entries are legacy strings (one unit at
    // the global item cost) or { key, price?, count? } objects (v0.23.0):
    // vendor-specific prices and foreverwiki pack deals ("Xc for N").
    $('#shop-buy-list').innerHTML = npc.shop.map(function (entry, idx) {
      const e = Mechanics.shopEntryOf(npc, idx);
      const item = e ? GameData.itemByKey(e.key) : null;
      if (!item) return '';
      const stats = itemStatsLine(item, p.durability[item.key]);
      const price = e.price !== null ? e.price : item.cost;
      const count = e.count;
      const afford = p.money >= price;
      const room = (item.maxcount || 99) - (p.inventory[item.key] || 0);
      const label = count > 1
        ? 'Buy ' + count + ' — ' + fmtMoney(price)
        : 'Buy — ' + fmtMoney(price);
      let action;
      if (room <= 0) action = '<span class="quest-locked">Pack full</span>';
      else if (room < count) action = '<span class="quest-locked">Not enough pack room</span>';
      else action = '<button data-action="buyitem" data-idx="' + idx + '"' +
        (afford ? '' : ' disabled') + '>' + label + '</button>';
      return '<li>' +
        iconImg(item.icon, item.name) + ' ' +
        '<span class="entity-name">' + esc(item.name) + '</span>' +
        (stats ? ' <span class="entity-meta">' + stats + '</span>' : '') + '<br>' +
        action +
        '</li>';
    }).join('');

    // Sell list — pack items this vendor buys (anything with a sell price,
    // excluding quest items which never have one).
    const sellable = Object.keys(p.inventory).filter(function (k) {
      if (p.inventory[k] <= 0) return false;
      const item = GameData.itemByKey(k);
      return item && item.type !== 'quest' && typeof item.sellprice === 'number';
    });
    $('#shop-sell-list').innerHTML = sellable.length
      ? sellable.map(function (key) {
          const item = GameData.itemByKey(key);
          const n = p.inventory[key];
          return '<li>' +
            iconImg(item.icon, item.name) + ' ' +
            '<span class="entity-name">' + esc(item.name) + '</span> ' +
            '<span class="entity-meta">×' + n + '</span><br>' +
            '<button data-action="sellitem" data-key="' + esc(key) + '">Sell — ' +
            fmtMoney(item.sellprice) + '</button>' +
            '</li>';
        }).join('')
      : '<li class="quest-locked">Nothing in your pack for ' + esc(npc.name) + ' to buy.</li>';
  }

  // ---------- Vendor & equipment actions ----------

  function openShop(npcId) {
    currentShopId = npcId;
    showView('shop');
  }

  function buyFromShop(idx) {
    const npc = GameData.npcById(currentShopId);
    const e = Mechanics.shopEntryOf(npc, idx);
    const item = e ? GameData.itemByKey(e.key) : null;
    if (!item) return;
    const r = Mechanics.buyShopEntry(state.player, npc, idx, GameData.itemByKey);
    if (!r.ok) {
      log('Cannot buy ' + item.name + ': ' + r.reason + '.', 'log-bad');
      return;
    }
    log('Bought ' + (r.count > 1 ? r.count + '× ' : '') + item.name +
      ' (−' + fmtMoney(r.cost) + ').', 'log-item');
    save();
    render();
  }

  function sellToVendor(key) {
    const item = GameData.itemByKey(key);
    if (!item) return;
    const r = Mechanics.sellItem(state.player, key, GameData.itemByKey);
    if (!r.ok) {
      log('Cannot sell ' + item.name + ': ' + r.reason + '.', 'log-bad');
      return;
    }
    log('Sold ' + item.name + ' (+' + fmtMoney(r.proceeds) + ').', 'log-item');
    save();
    render();
  }

  function repairEverything() {
    const r = Mechanics.repairAll(state.player, GameData.itemByKey);
    if (!r.ok) {
      log('Cannot repair: ' + r.reason + '.', 'log-bad');
      return;
    }
    log('Repaired ' + r.repaired.length + ' item' + (r.repaired.length === 1 ? '' : 's') +
      ' (−' + fmtMoney(r.cost) + ').', 'log-item');
    save();
    render();
  }

  function equipFromPack(key) {
    const item = GameData.itemByKey(key);
    if (!item) return;
    const r = Mechanics.equipItem(state.player, key, GameData.itemByKey);
    if (!r.ok) {
      log('Cannot equip ' + item.name + ': ' + r.reason + '.', 'log-bad');
      return;
    }
    let msg = 'Equipped ' + item.name + '.';
    if (r.replaced) {
      const old = GameData.itemByKey(r.replaced);
      msg += ' ' + (old ? old.name : r.replaced) + ' goes back in your pack.';
    }
    log(msg, 'log-item');
    save();
    render();
  }

  function unequipToPack(slot) {
    const r = Mechanics.unequipItem(state.player, slot);
    if (!r.ok) return;
    const item = GameData.itemByKey(r.key);
    log('Unequipped ' + (item ? item.name : r.key) + '.', 'log-item');
    save();
    render();
  }

  // ---------- Mining ----------

  function doMine(nodeKey) {
    const node = GameData.nodeByKey(nodeKey);
    if (!node || combat) return;
    const p = state.player;
    if (!state.nodes[nodeKey]) {
      state.nodes[nodeKey] = { charges: node.charges, readyAt: 0 };
    }
    const st = state.nodes[nodeKey];
    const r = Mechanics.mineNode(p, node, st, RNG, Date.now());
    if (!r.ok) {
      log('Cannot mine the ' + node.name + ': ' + r.reason + '.', 'log-bad');
      renderLog();
      return;
    }
    log('You mine the ' + node.name + '.');
    for (const drop of r.loot) {
      const item = GameData.itemByKey(drop.key);
      // Same quest-item cap as combat loot (v0.11.1).
      let wanted = drop.count;
      if (item && item.type === 'quest') {
        wanted = Math.min(drop.count, collectNeedFor(drop.key));
        if (wanted <= 0) continue;
      }
      const added = Mechanics.grantItems(p, drop.key, wanted, GameData.itemByKey);
      if (added > 0) {
        log('You get ' + (item ? item.name : drop.key) + ' ×' + added + '.', 'log-item');
        progressCollect(drop.key, added);
      } else {
        log('Your pack is full — the ' + (item ? item.name : drop.key) + ' is lost.', 'log-bad');
      }
    }
    if (r.skillGained > 0) {
      log('Mining skill increases to ' + p.professions.mining + '!', 'log-level');
    }
    if (r.depleted) {
      log('The ' + node.name + ' is depleted — it reforms in ~' + node.respawnSec + 's.');
    } else {
      log('The vein holds ' + r.chargesLeft + ' more charge' +
        (r.chargesLeft === 1 ? '' : 's') + '.');
    }
    save();
    render();
  }

  // Gathering a quest object (v0.29.0). Same loot grant + quest cap as
  // mining, but ungated. Objects only yield what an active quest wants;
  // if nothing is wanted the object is left untouched — unique nodes
  // (respawnSec 0) never come back, so a wasted swing would be permanent.
  function doGather(nodeKey) {
    const node = GameData.nodeByKey(nodeKey);
    if (!node || combat) return;
    const p = state.player;
    const loot = node.loot || [];
    const anyWanted = loot.some(function (entry) {
      const item = GameData.itemByKey(entry.item);
      return item && item.type === 'quest' && collectNeedFor(entry.item) > 0;
    });
    const hasFreeLoot = loot.some(function (entry) {
      const item = GameData.itemByKey(entry.item);
      return !item || item.type !== 'quest';
    });
    if (!anyWanted && !hasFreeLoot) {
      log('You have no reason to take anything from the ' + node.name +
        ' — it is left untouched.');
      renderLog();
      return;
    }
    if (!state.nodes[nodeKey]) {
      state.nodes[nodeKey] = { charges: node.charges, readyAt: 0 };
    }
    const st = state.nodes[nodeKey];
    const r = Mechanics.gatherNode(p, node, st, RNG, Date.now());
    if (!r.ok) {
      log('Cannot gather from the ' + node.name + ': ' + r.reason + '.', 'log-bad');
      renderLog();
      return;
    }
    log('You gather from the ' + node.name + '.');
    for (const drop of r.loot) {
      const item = GameData.itemByKey(drop.key);
      // Same quest-item cap as combat loot (v0.11.1).
      let wanted = drop.count;
      if (item && item.type === 'quest') {
        wanted = Math.min(drop.count, collectNeedFor(drop.key));
        if (wanted <= 0) continue;
      }
      const added = Mechanics.grantItems(p, drop.key, wanted, GameData.itemByKey);
      if (added > 0) {
        log('You get ' + (item ? item.name : drop.key) + ' ×' + added + '.', 'log-item');
        progressCollect(drop.key, added);
      } else {
        log('Your pack is full — the ' + (item ? item.name : drop.key) + ' is lost.', 'log-bad');
      }
    }
    if (r.depleted) {
      log(node.respawnSec > 0
        ? 'The ' + node.name + ' is depleted — it reforms in ~' + node.respawnSec + 's.'
        : 'The ' + node.name + ' is gone for good.');
    } else {
      log('It holds ' + r.chargesLeft + ' more charge' +
        (r.chargesLeft === 1 ? '' : 's') + '.');
    }
    save();
    render();
  }

  // Using a quest object (v0.33.0): e.g. the three Attack Plans hidden
  // in Kolkar Crag. One-shot — the object is destroyed and never comes
  // back (charges 1, respawnSec 0). Only the quest the object belongs to
  // advances; with no active quest the object is left untouched.
  function doUseObject(nodeKey) {
    const node = GameData.nodeByKey(nodeKey);
    if (!node || combat || !node.useQuest) return;
    const q = GameData.questById(node.useQuest);
    if (!q) return;
    const entry = state.quests[q.id];
    const k = Mechanics.questKey('use', node.wowheadId);
    if (!entry) {
      log('There is no reason to touch the ' + node.name +
        ' — it is left untouched.');
      renderLog();
      return;
    }
    let want = null;
    for (const o of q.objectives || []) {
      if (o.type === 'use' && o.target === node.wowheadId) { want = o; break; }
    }
    const count = want ? (typeof want.count === 'number' ? want.count : 1) : 0;
    const have = entry.progress[k] || 0;
    if (!want || have >= count) {
      log('The ' + node.name + ' is of no use to you right now — ' +
        'it is left untouched.');
      renderLog();
      return;
    }
    if (!state.nodes[nodeKey]) {
      state.nodes[nodeKey] = { charges: node.charges, readyAt: 0 };
    }
    const st = state.nodes[nodeKey];
    if (st.charges <= 0) {
      log('The ' + node.name + ' is already destroyed.');
      renderLog();
      return;
    }
    st.charges -= 1;
    if (st.charges <= 0) st.readyAt = 0; // one-shot: gone for good
    entry.progress[k] = have + 1;
    log('You destroy the ' + node.name + '.', 'log-good');
    checkQuestReady(q, entry.progress);
    save();
    render();
  }

  function learnProfession(profId) {
    const prof = GameData.professionById(profId);
    if (!prof) return;
    const r = Mechanics.learnProfession(state.player, prof);
    if (!r.ok) {
      log('Cannot learn ' + prof.name + ': ' + r.reason + '.', 'log-bad');
      renderLog();
      return;
    }
    log('You learn ' + prof.name + '!' +
      (r.cost > 0 ? ' (−' + fmtMoney(r.cost) + ')' : ''), 'log-item');
    save();
    render();
  }

  function useItemFromPack(key) {
    const p = state.player;
    const item = GameData.itemByKey(key);
    if (!item) return;
    // Quest voucher (v0.30.0): using it accepts the quest it begins (e.g.
    // Valley of Trials Gift Voucher → Welcome!). The voucher is not consumed
    // here — it is a collect objective, handed in at turn-in. Collect
    // progress is seeded from what the player already carries.
    if (item.use && typeof item.use.quest === 'number') {
      const q = GameData.questById(item.use.quest);
      if (!q || !q.implemented) {
        log('The ' + item.name + ' does nothing in this prototype.', 'log-bad');
      } else if (state.completedQuests.indexOf(q.id) !== -1) {
        log('You have already completed ' + q.name + '.');
      } else if (state.quests[q.id]) {
        log('You have already accepted ' + q.name + '.');
      } else {
        const entry = { state: 'active', progress: {} };
        for (const o of q.objectives || []) {
          if (o.type === 'collect') {
            const have = p.inventory[o.target] || 0;
            if (have > 0) {
              entry.progress[Mechanics.questKey('collect', o.target)] =
                Math.min(have, o.count || 1);
            }
          }
        }
        state.quests[q.id] = entry;
        log('You use the ' + item.name + '. Quest accepted: ' + q.name + '!',
          'log-item');
      }
      save();
      render();
      return;
    }
    // Food with an HP effect (v0.10.0): start the heal-over-time buff.
    if (item.use && typeof item.use.hp === 'number') {
      const f = Mechanics.useFood(p, item);
      if (!f.ok) {
        log('Cannot use ' + item.name + ': ' + f.reason + '.', 'log-bad');
        renderLog();
        return;
      }
      if (f.replaced) log('You put away what you were eating.');
      log('You eat a ' + item.name + '. (+' + item.use.hp + ' HP over ' +
        item.use.sec + 's)', 'log-item');
      save();
      render();
      return;
    }
    // Mana drink (v0.11.0): start the mana-over-time buff (mages only).
    if (item.use && typeof item.use.mana === 'number') {
      const d = Mechanics.useDrink(p, item);
      if (!d.ok) {
        log('Cannot use ' + item.name + ': ' + d.reason + '.', 'log-bad');
        renderLog();
        return;
      }
      if (d.replaced) log('You set down what you were drinking.');
      log('You drink a ' + item.name + '. (+' + item.use.mana + ' mana over ' +
        item.use.sec + 's)', 'log-item');
      save();
      render();
      return;
    }
    const r = Mechanics.useProfessionBook(p, item, GameData.professionById);
    if (!r.ok) {
      log('Cannot use ' + item.name + ': ' + r.reason + '.', 'log-bad');
      renderLog();
      return;
    }
    const prof = GameData.professionById(item.use.prof);
    if (r.taught) log('You learn ' + prof.name + '!', 'log-item');
    log(prof.name + ' skill increases to ' + p.professions[item.use.prof] +
      (r.capped ? ' (the maximum).' : '!'), 'log-level');
    save();
    render();
  }

  function renderLog() {
    const el = $('#log');
    el.innerHTML = logEntries.map(function (e) {
      return '<p class="' + e.cls + '">&gt; ' + esc(e.text) + '</p>';
    }).join('');
    el.scrollTop = el.scrollHeight;

    // Banner: the most recent event, pinned at the top of the screen.
    const banner = $('#last-log');
    banner.classList.remove('log-good', 'log-bad', 'log-item', 'log-level');
    if (logEntries.length) {
      const last = logEntries[logEntries.length - 1];
      banner.textContent = last.text;
      if (last.cls) banner.classList.add(last.cls);
      banner.classList.remove('hidden');
    } else {
      banner.textContent = '';
      banner.classList.add('hidden');
    }
  }

  // ---------- Actions ----------

  function openNpc(id) {
    currentNpcId = id;
    const npc = GameData.npcById(id);
    log('You speak with ' + npc.name + '.');

    // Complete talk objectives for active quests targeting this NPC.
    for (const key in state.quests) {
      const q = GameData.questById(Number(key));
      if (!q) continue;
      const progress = state.quests[key].progress;
      for (const o of q.objectives) {
        if (o.type === 'talk' && o.target === id) {
          const k = Mechanics.questKey('talk', id);
          const need = typeof o.count === 'number' ? o.count : 1;
          if ((progress[k] || 0) < need) {
            progress[k] = need;
            log('Objective updated: ' + q.name + ' — Speak with ' + npc.name + '.', 'log-item');
          }
        }
      }
    }
    save();
    showView('npc');
  }

  // ---------- Combat (tick-based session) ----------
  // Combat advances one tick at a time so the player can spend Rage on
  // skills between blows. Mechanics stays pure; the UI drives the timers.

  function doFight(mobId) {
    if (combat) return; // overlay blocks input anyway; safety net
    const mob = GameData.mobById(mobId);
    const p = state.player;
    // Population gate (v0.19.0): a depleted mob type stays empty until its
    // respawn timer elapses.
    const pop = Mechanics.mobPopulation(mob, state.mobs[mobId], Date.now());
    if (pop.readyInMs > 0) {
      log(mobDepletedMsg(mob), 'log-bad');
      renderLog();
      return;
    }
    combat = {
      mob: mob,
      // Real player object: mechanics reads level/equipment/durability and
      // wears equipped items in place; itemOf keeps mechanics DOM/data-free.
      session: Mechanics.createCombat(mob, p, GameData.itemByKey),
      timer: null,
      fast: false,
      finished: false
    };
    openCombatOverlay(mob);
    updateCombatUi();
    scheduleCombatTick();
  }

  function combatPlayerRef() {
    // The live player object — wearEquipped() mutates durability in place.
    return state.player;
  }

  function scheduleCombatTick() {
    if (!combat || combat.finished) return;
    const ms = combat.fast ? Mechanics.CONFIG.combatSkipTickMs : Mechanics.CONFIG.combatTickMs;
    combat.timer = setTimeout(combatTick, ms);
  }

  function combatTick() {
    if (!combat || combat.finished) return;
    const lines = Mechanics.combatTick(combat.session, combat.mob, combatPlayerRef(), RNG);
    appendCombatLines(lines);
    updateCombatUi();
    if (combat.session.over) finishCombat();
    else scheduleCombatTick();
  }

  function useCombatSkill(skillId) {
    if (!combat || combat.finished) return;
    const skill = GameData.skillById(skillId);
    if (!skill) return;
    const lines = Mechanics.useSkill(combat.session, skill, combat.mob, combatPlayerRef(), RNG);
    if (!lines) return; // not enough rage / already used — button should be disabled
    appendCombatLines(lines);
    updateCombatUi();
    if (combat.session.over) finishCombat();
  }

  function withdrawCombat() {
    if (!combat || combat.finished) return;
    combat.session.over = true;
    combat.session.result = 'withdraw';
    finishCombat();
  }

  function toggleCombatSpeed() {
    if (!combat || combat.finished) return;
    combat.fast = !combat.fast;
    $('#combat-speed').textContent = combat.fast ? 'Normal ⏱' : 'Fast ⏩';
    if (combat.timer) clearTimeout(combat.timer);
    scheduleCombatTick();
  }

  function appendCombatLines(lines) {
    const feed = $('#combat-feed');
    lines.forEach(function (l) {
      const el = document.createElement('p');
      if (l.cls) el.className = l.cls;
      el.textContent = '> ' + l.text;
      feed.appendChild(el);
      feed.scrollTop = feed.scrollHeight;
      log(l.text, l.cls); // keeps the main log + top banner in sync
    });
  }

  function openCombatOverlay(mob) {
    const p = state.player;
    const cls = p.class ? GameData.classById(p.class) : null;
    $('#combat-title').textContent = 'You vs. ' + mob.name;
    $('#combat-player-name').innerHTML =
      iconImg(cls ? cls.icon : '', p.name || 'You') + ' ' + esc(p.name || 'You');
    $('#combat-mob-name').textContent = mob.name;
    $('#combat-feed').innerHTML = '';

    const pBar = $('#combat-player-bar');
    const mBar = $('#combat-mob-bar');
    pBar.style.transition = 'none';
    mBar.style.transition = 'none';
    pBar.style.width = '100%';
    mBar.style.width = '100%';
    requestAnimationFrame(function () {
      pBar.style.transition = 'width 250ms linear';
      mBar.style.transition = 'width 250ms linear';
    });

    // Resource row (Rage for warriors, Mana for mages) + skill buttons.
    const hasResource = !!p.class;
    $('#combat-resource-row').classList.toggle('hidden', !hasResource);
    const isMage = p.class === 'mage';
    $('#combat-resource-label').textContent = isMage ? 'Mana' : 'Rage';
    $('#combat-resource-bar').classList.toggle('hp-mana', isMage);
    $('#combat-resource-bar').classList.toggle('hp-rage', !isMage);
    const skillWrap = $('#combat-skills');
    if (hasResource && p.skills.length) {
      skillWrap.classList.remove('hidden');
      skillWrap.innerHTML = p.skills.map(function (id) {
        const s = GameData.skillById(id);
        if (!s) return '';
        const cost = s.manaCost ? s.manaCost + ' mana' : s.rageCost;
        return '<button data-action="useskill" data-skill="' + esc(s.id) + '" title="' +
          esc(s.desc) + '">' + iconImg(s.icon, s.name) + ' ' + esc(s.name) +
          ' <span class="skill-rage">' + cost + '</span></button>';
      }).join('');
    } else {
      skillWrap.classList.add('hidden');
      skillWrap.innerHTML = '';
    }

    $('#combat-close').classList.add('hidden');
    $('#combat-withdraw').classList.remove('hidden');
    $('#combat-speed').classList.remove('hidden');
    $('#combat-speed').textContent = 'Fast ⏩';
    $('#combat-overlay').classList.remove('hidden');
  }

  function updateCombatUi() {
    if (!combat) return;
    const s = combat.session;
    const p = state.player;
    const pMax = Mechanics.maxHp(p.level);
    const mobMax = Mechanics.mobHealth(combat.mob);

    $('#combat-player-hp').textContent = Math.max(0, s.playerHp) + '/' + pMax;
    $('#combat-mob-hp').textContent = Math.max(0, s.mobHp) + '/' + mobMax;
    $('#combat-player-bar').style.width = Math.max(0, s.playerHp / pMax * 100) + '%';
    $('#combat-mob-bar').style.width = Math.max(0, s.mobHp / mobMax * 100) + '%';

    if (p.class === 'mage') {
      const mMax = Mechanics.manaMax(p);
      $('#combat-resource-text').textContent = (p.mana || 0) + '/' + mMax;
      $('#combat-resource-bar').style.width =
        Math.max(0, Math.min(100, (p.mana || 0) / mMax * 100)) + '%';
    } else if (p.class) {
      $('#combat-resource-text').textContent = s.rage + '/' + Mechanics.CONFIG.rageMax;
      $('#combat-resource-bar').style.width = (s.rage / Mechanics.CONFIG.rageMax * 100) + '%';
    }
    if (p.class) {
      document.querySelectorAll('#combat-skills button[data-action="useskill"]').forEach(function (btn) {
        const skill = GameData.skillById(btn.dataset.skill);
        btn.disabled = !skill || !Mechanics.canUseSkill(s, skill, p);
      });
    }
  }

  // Apply the session outcome to persistent state; called once when combat ends.
  function finishCombat() {
    if (!combat || combat.finished) return;
    combat.finished = true;
    if (combat.timer) clearTimeout(combat.timer);

    const s = combat.session;
    const mob = combat.mob;
    const p = state.player;

    if (s.result === 'victory') {
      p.hp = Math.max(0, s.playerHp);
      state.stats.kills += 1;

      const xp = Mechanics.mobXp(mob, p.level);
      const levels = Mechanics.applyXp(p, xp);
      log('+' + xp + ' XP.', 'log-good');
      if (levels > 0) log('Level up! You are now level ' + p.level + '.', 'log-level');

      const loot = Mechanics.rollLoot(mob, RNG);
      if (loot.money > 0) {
        p.money += loot.money;
        log('You pick up ' + fmtMoney(loot.money) + '.', 'log-item');
      }
      for (const drop of loot.items) {
        const item = GameData.itemByKey(drop.key);
        // Quest items only land up to what an active quest still needs
        // (v0.11.1); excess drops simply don't drop. Progress counts the
        // amount actually granted (pack-full safe).
        let wanted = drop.count;
        if (item && item.type === 'quest') {
          wanted = Math.min(drop.count, collectNeedFor(drop.key));
          if (wanted <= 0) continue;
        }
        const added = Mechanics.grantItems(p, drop.key, wanted, GameData.itemByKey);
        if (added > 0) {
          log('Loot: ' + (item ? item.name : drop.key) + ' ×' + added + '.', 'log-item');
          progressCollect(drop.key, added);
        } else {
          log('Your pack is full — the ' + (item ? item.name : drop.key) + ' is lost.', 'log-bad');
        }
      }
      progressKill(mob.wowheadId);
      // Population model (v0.19.0): the kill spends one spawn of this type;
      // emptying the type starts its respawn timer.
      const emptied = Mechanics.killMob(mob, state.mobs, Date.now());
      if (emptied) {
        log(mobDepletedMsg(mob), 'log-bad');
      }
    } else if (s.result === 'defeat') {
      state.stats.defeats += 1;
      p.hp = Math.ceil(Mechanics.maxHp(p.level) * Mechanics.CONFIG.defeatHpFrac);
    } else {
      // Withdrew — keep whatever HP the fight left you with.
      p.hp = Math.max(0, s.playerHp);
    }

    save();
    updateCombatUi();
    $('#combat-withdraw').classList.add('hidden');
    $('#combat-speed').classList.add('hidden');
    $('#combat-skills').classList.add('hidden');
    $('#combat-close').classList.remove('hidden');
    $('#combat-close').focus();
  }

  function endCombat() {
    if (combat) {
      if (combat.timer) clearTimeout(combat.timer);
      combat = null;
    }
    $('#combat-overlay').classList.add('hidden');
    render(); // refresh HP/level/money shown behind the overlay
  }

  function progressKill(mobId) {
    for (const key in state.quests) {
      const q = GameData.questById(Number(key));
      if (!q) continue;
      const progress = state.quests[key].progress;
      for (const o of q.objectives) {
        if (o.type === 'kill' && o.target === mobId) {
          const k = Mechanics.questKey('kill', mobId);
          progress[k] = (progress[k] || 0) + 1;
          checkQuestReady(q, progress);
        }
      }
    }
  }

  function progressCollect(itemKey, count) {
    for (const key in state.quests) {
      const q = GameData.questById(Number(key));
      if (!q) continue;
      const progress = state.quests[key].progress;
      for (const o of q.objectives) {
        if (o.type === 'collect' && o.target === itemKey) {
          const k = Mechanics.questKey('collect', itemKey);
          progress[k] = (progress[k] || 0) + count;
          checkQuestReady(q, progress);
        }
      }
    }
  }

  // Remaining collect need of an item across all active quests (v0.11.1).
  // Quest items only drop — and only up to — what an active quest still
  // needs, so the pack count always matches the quest text; turn-in then
  // consumes exactly the required amount (completeQuest).
  function collectNeedFor(itemKey) {
    let need = 0;
    for (const key in state.quests) {
      const q = GameData.questById(Number(key));
      if (!q) continue;
      const progress = state.quests[key].progress;
      for (const o of q.objectives) {
        if (o.type === 'collect' && o.target === itemKey) {
          const k = Mechanics.questKey('collect', itemKey);
          const count = typeof o.count === 'number' ? o.count : 1;
          need += Math.max(0, count - (progress[k] || 0));
        }
      }
    }
    return need;
  }

  // Remaining `use` need of an object across all active quests
  // (v0.33.0) — gates the "Use" button on quest objects.
  function useNeedFor(objectId) {
    let need = 0;
    for (const key in state.quests) {
      const q = GameData.questById(Number(key));
      if (!q) continue;
      const progress = state.quests[key].progress;
      for (const o of q.objectives) {
        if (o.type === 'use' && o.target === objectId) {
          const k = Mechanics.questKey('use', objectId);
          const count = typeof o.count === 'number' ? o.count : 1;
          need += Math.max(0, count - (progress[k] || 0));
        }
      }
    }
    return need;
  }

  function checkQuestReady(q, progress) {
    if (Mechanics.isQuestReady(q, progress) && state.quests[q.id].state !== 'ready') {
      state.quests[q.id].state = 'ready';
      log('Quest ready to turn in: ' + q.name + '!', 'log-level');
    }
  }

  function acceptQuest(questId) {
    const q = GameData.questById(questId);
    if (!q || !q.implemented || state.quests[questId]) return;
    if (q.reqLevel > state.player.level) return;
    if (q.reqQuest && state.completedQuests.indexOf(q.reqQuest) === -1) return;
    state.quests[questId] = { state: 'active', progress: {} };
    log('Quest accepted: ' + q.name + '.', 'log-item');
    // Items handed over on accept (v0.29.0): e.g. Foreman's Blackjack.
    const p = state.player;
    for (const g of q.grantItems || []) {
      const item = GameData.itemByKey(g.item);
      const added = Mechanics.grantItems(p, g.item, g.count || 1, GameData.itemByKey);
      if (added > 0) {
        log('You receive ' + (item ? item.name : g.item) + ' ×' + added + '.', 'log-item');
      }
    }
    save();
    render();
  }

  function turnInQuest(questId) {
    const q = GameData.questById(questId);
    const entry = state.quests[questId];
    if (!q || !entry) return;

    if (q.itemChoices && q.itemChoices.length) {
      // Show reward choice buttons instead of turning in immediately.
      pendingTurnIn = questId;
      render();
      return;
    }
    completeQuest(q, null);
  }

  function completeQuest(q, choiceKey) {
    const p = state.player;
    // Hand in collect items (v0.11.1): the quest takes exactly what it
    // asked for; anything beyond that never landed in the first place.
    for (const o of q.objectives || []) {
      if (o.type === 'collect') {
        const count = typeof o.count === 'number' ? o.count : 1;
        const removed = Mechanics.removeItems(p, o.target, count);
        if (removed > 0) {
          const item = GameData.itemByKey(o.target);
          log('You hand over ' + removed + ' × ' +
            (item ? item.name : o.target) + '.', 'log-item');
        }
      }
    }
    // Items returned on turn-in (v0.29.0): e.g. the Foreman's Blackjack.
    for (const r of q.removeItems || []) {
      const removed = Mechanics.removeItems(p, r.item, r.count || 1);
      if (removed > 0) {
        const item = GameData.itemByKey(r.item);
        log('You return ' + removed + ' × ' +
          (item ? item.name : r.item) + '.', 'log-item');
      }
    }
    if (q.money > 0) {
      p.money += q.money;
      log('Reward: ' + fmtMoney(q.money) + '.', 'log-item');
    }
    // Reputation (v0.16.0): faction standings awarded on turn-in.
    if (q.reputation) {
      for (const faction in q.reputation) {
        const amount = q.reputation[faction] || 0;
        if (amount <= 0) continue;
        p.reputation[faction] = (p.reputation[faction] || 0) + amount;
        log('Reward: +' + amount + ' reputation with ' +
          factionName(faction) + '.', 'log-item');
      }
    }
    // Fixed reward items (v0.29.0): e.g. 10 × Cactus Apple Surprise.
    for (const r of q.rewardItems || []) {
      const item = GameData.itemByKey(r.item);
      const added = Mechanics.grantItems(p, r.item, r.count || 1, GameData.itemByKey);
      if (added > 0) {
        log('Reward: ' + added + ' × ' +
          (item ? item.name : r.item) + '.', 'log-item');
      }
    }
    if (choiceKey) {
      Mechanics.grantItems(p, choiceKey, 1, GameData.itemByKey);
      const item = GameData.itemByKey(choiceKey);
      log('Reward: ' + (item ? item.name : choiceKey) + '.', 'log-item');
    }
    const xp = Mechanics.questXp(q);
    const levels = Mechanics.applyXp(p, xp);
    log('Quest complete: ' + q.name + '! +' + xp + ' XP.', 'log-good');
    if (levels > 0) log('Level up! You are now level ' + p.level + '.', 'log-level');

    delete state.quests[q.id];
    state.completedQuests.push(q.id);
    pendingTurnIn = null;
    save();

    // Re-render (render() also refreshes the log banner; a bare renderNpc()
    // would skip renderLog() and leave the turn-in lines unshown — v0.11.1).
    render();
  }

  // Travel to another location (exits are data-driven; see docs/spec.md §5.8).
  function travelTo(locId) {
    if (combat) return; // safety net — the combat overlay blocks input anyway
    const loc = GameData.locationById(locId);
    if (!loc) return;
    state.player.location = locId;
    log('You travel to ' + loc.name + ', ' + loc.zone + '.');
    save();
    showView('location');
  }

  // ---------- Character roster (v0.14.0) ----------
  // The roster (GameState, ROSTER_KEY) holds one save object per completed
  // character; the active character is mirrored to the save key on every
  // save(). Switching, deleting, and creating go through here.

  function stopCombatForSwitch() {
    if (combat) {
      if (combat.timer) clearTimeout(combat.timer);
      combat = null;
      $('#combat-overlay').classList.add('hidden');
    }
  }

  function resetUiState() {
    currentNpcId = null;
    currentShopId = null;
    pendingTurnIn = null;
    logEntries = [];
  }

  function timeAgo(ts) {
    const d = Date.now() - (ts || 0);
    if (d < 60000) return 'just now';
    if (d < 3600000) return Math.floor(d / 60000) + 'm ago';
    if (d < 86400000) return Math.floor(d / 3600000) + 'h ago';
    return Math.floor(d / 86400000) + 'd ago';
  }

  function openCharacters() {
    // Make sure the active character is on the roster (save() mirrors it on
    // every state change, but a just-created character may not have saved).
    if (state.player.id && state.player.class) GameState.upsertRoster(state);
    renderChars();
    $('#chars-overlay').classList.remove('hidden');
  }

  function closeCharacters() {
    $('#chars-overlay').classList.add('hidden');
  }

  function renderChars() {
    const list = GameState.loadRoster();
    const ul = $('#chars-list');
    if (!list.length) {
      ul.innerHTML = '<li class="char-meta">No characters yet.</li>';
      return;
    }
    ul.innerHTML = list.map(function (s) {
      const p = s.player;
      const cls = GameData.classById(p.class);
      const race = GameData.raceById(p.race);
      const active = state && state.player.id === p.id;
      const icon = cls ? '<img class="icon icon-class" src="' + esc(cls.icon) + '" alt="">' : '';
      const meta = 'Lv ' + p.level + ' ' + (race ? esc(race.name) + ' ' : '') +
        (cls ? esc(cls.name) : '') + ' · saved ' + timeAgo(s.savedAt);
      return '<li class="char-row' + (active ? ' active' : '') + '">' +
        '<div class="char-info">' +
          '<span class="char-name">' + icon + esc(p.name) + (active ? ' <em>(current)</em>' : '') + '</span>' +
          '<span class="char-meta">' + meta + '</span>' +
        '</div>' +
        (active ? '' :
          '<button class="btn-small" data-action="charswitch" data-id="' + esc(p.id) + '">Play</button>') +
        '<button class="btn-small" data-action="charsdelete" data-id="' + esc(p.id) + '">Delete</button>' +
      '</li>';
    }).join('');
  }

  function switchCharacter(id) {
    const s = GameState.rosterById(id);
    if (!s) return;
    stopCombatForSwitch();
    resetUiState();
    state = s;
    save(); // re-mirror as the active character
    log('Welcome back, ' + state.player.name + '.');
    closeCharacters();
    showView('location');
  }

  function deleteCharacter(id) {
    const s = GameState.rosterById(id);
    const name = s ? s.player.name : 'this character';
    if (!window.confirm('Delete ' + name + '? This cannot be undone.')) return;
    GameState.removeFromRoster(id);
    if (state && state.player.id === id) {
      // Deleting the character being played clears the active save too and
      // re-opens creation (the old Reset behavior).
      stopCombatForSwitch();
      resetUiState();
      GameState.reset();
      state = GameState.newState();
      closeCharacters();
      log('A new adventure begins.');
      showView('location');
      openCreation();
    } else {
      renderChars();
    }
  }

  function newCharacter() {
    // The current character is already mirrored on the roster (openCharacters
    // upserts on open). Swap in a blank state and open creation.
    stopCombatForSwitch();
    resetUiState();
    state = GameState.newState();
    save(); // blank active save; the roster keeps the previous character(s)
    closeCharacters();
    log('A new adventure begins.');
    showView('location');
    openCreation();
  }

  // ---------- Character creation ----------

  function renderCreation() {
    $('#create-classes').innerHTML = DATA.classes.map(function (c) {
      const sel = pickedClass === c.id;
      return '<button type="button" class="class-card' + (sel ? ' selected' : '') +
        '" data-action="pickclass" data-class="' + esc(c.id) + '">' +
        iconImg(c.icon, c.name, 'icon-class') + ' ' +
        '<span class="quest-name">' + esc(c.name) + '</span> ' +
        '<span class="quest-level">(Resource: ' + esc(c.resource) + ')</span><br>' +
        '<span class="quest-summary">' + esc(c.description) + '</span>' +
        '</button>';
    }).join('');

    // Race cards with race portraits (retail character-creation icons;
    // sourcing note in docs/TODO.md).
    $('#create-races').innerHTML = (DATA.races || []).map(function (r) {
      const sel = pickedRace === r.id;
      return '<button type="button" class="class-card' + (sel ? ' selected' : '') +
        '" data-action="pickerace" data-race="' + esc(r.id) + '">' +
        iconImg(r.icon, r.name, 'icon-race') + ' ' +
        '<span class="quest-name">' + esc(r.name) + '</span><br>' +
        '<span class="quest-summary">' + esc(r.description) + '</span>' +
        '</button>';
    }).join('');
  }

  function openCreation() {
    pickedClass = null;
    // Preselect a race the save already has (migrated saves default to
    // 'human'); fresh characters start unchosen.
    pickedRace = (state.player.race && GameData.raceById(state.player.race))
      ? state.player.race : null;
    $('#create-name').value = state.player.name || '';
    document.querySelectorAll('input[name="create-gender"]').forEach(function (r) {
      r.checked = state.player.gender === r.value;
    });
    $('#create-error').classList.add('hidden');
    renderCreation();
    updateCreateValidity();
    $('#creation-overlay').classList.remove('hidden');
  }

  function updateCreateValidity() {
    const name = $('#create-name').value.trim();
    const genderEl = document.querySelector('input[name="create-gender"]:checked');
    const ok = !!(name && genderEl && pickedRace && pickedClass);
    $('#create-begin').disabled = !ok;
    return { ok: ok, name: name, gender: genderEl ? genderEl.value : null };
  }

  function beginAdventure() {
    const v = updateCreateValidity();
    const errEl = $('#create-error');
    if (!v.ok) {
      errEl.textContent = 'Please enter a name, choose a gender, race, and class.';
      errEl.classList.remove('hidden');
      return;
    }
    const p = state.player;
    p.name = v.name;
    p.gender = v.gender;
    p.race = pickedRace;
    p.class = pickedClass;
    const cls = GameData.classById(pickedClass);
    const race = GameData.raceById(pickedRace);
    // Races pick their starting zone (v0.20.0: Human → Northshire Abbey,
    // Orc → Valley of Trials). Falls back to the base location.
    p.location = (race && race.startingLocation) || 'northshire-abbey';
    p.skills = (cls.startingSkills || []).slice();
    // Mages begin with a full mana pool (v0.11.0); others carry none.
    p.mana = pickedClass === 'mage' ? Mechanics.manaMax(p) : 0;
    p.drink = null;
    save();
    $('#creation-overlay').classList.add('hidden');
    log('Welcome, ' + p.name + ' the ' + (race ? race.name + ' ' : '') + cls.name + '!',
      'log-level');
    const loc = GameData.locationById(p.location);
    if (loc) log('You begin your journey in ' + loc.name + ', ' + loc.zone + '.');
    // Race starting items (v0.30.0): e.g. Orcs begin with the Valley of
    // Trials Gift Voucher in their pack (retail: Collector's Edition promo).
    for (const g of (race && race.startingItems) || []) {
      const item = GameData.itemByKey(g.item);
      const added = Mechanics.grantItems(p, g.item, g.count || 1, GameData.itemByKey);
      if (added > 0) {
        log('You receive ' + (item ? item.name : g.item) + ' ×' + added + '.',
          'log-item');
      }
    }
    showView('location');
  }

  // ---------- Event wiring ----------

  function onClick(e) {
    const btn = e.target.closest('button[data-action]');
    // The listener is wired before init() finishes loading data/state, so a
    // click during that window would hit renderers with state === null.
    if (!btn || btn.disabled || !state) return;
    const action = btn.dataset.action;

    if (action === 'characters') openCharacters();
    else if (action === 'charsback') closeCharacters();
    else if (action === 'charswitch') switchCharacter(btn.dataset.id);
    else if (action === 'charsdelete') deleteCharacter(btn.dataset.id);
    else if (action === 'charsnew') newCharacter();
    else if (action === 'combatclose') endCombat();
    else if (action === 'combatwithdraw') withdrawCombat();
    else if (action === 'combatspeed') toggleCombatSpeed();
    else if (action === 'useskill') useCombatSkill(btn.dataset.skill);
    else if (action === 'talk') openNpc(Number(btn.dataset.id));
    else if (action === 'fight') doFight(Number(btn.dataset.id));
    else if (action === 'back') showView('location');
    else if (action === 'backtonpc') showView(currentNpcId ? 'npc' : 'location');
    else if (action === 'questlog') showView('questlog');
    else if (action === 'inventory') showView('inventory');
    else if (action === 'travel') travelTo(btn.dataset.id);
    else if (action === 'mine') doMine(btn.dataset.node);
    else if (action === 'gather') doGather(btn.dataset.node);
    else if (action === 'use') doUseObject(btn.dataset.node);
    else if (action === 'learnprof') learnProfession(btn.dataset.prof);
    else if (action === 'useitem') useItemFromPack(btn.dataset.key);
    else if (action === 'accept') acceptQuest(Number(btn.dataset.quest));
    else if (action === 'turnin') turnInQuest(Number(btn.dataset.quest));
    else if (action === 'buyskill') buySkill(btn.dataset.skill);
    else if (action === 'openshop') openShop(Number(btn.dataset.id));
    else if (action === 'buyitem') buyFromShop(Number(btn.dataset.idx));
    else if (action === 'sellitem' || action === 'sellsimple') sellToVendor(btn.dataset.key);
    else if (action === 'repairall') repairEverything();
    else if (action === 'equip') equipFromPack(btn.dataset.key);
    else if (action === 'unequip') unequipToPack(btn.dataset.slot);
    else if (action === 'pickclass') {
      pickedClass = btn.dataset.class;
      renderCreation();
      updateCreateValidity();
    }
    else if (action === 'pickerace') {
      pickedRace = btn.dataset.race;
      renderCreation();
      updateCreateValidity();
    }
    else if (action === 'createbegin') beginAdventure();
    else if (action === 'choose') {
      const q = GameData.questById(pendingTurnIn);
      if (q) completeQuest(q, btn.dataset.choice);
    }
  }

  // Render reward-choice buttons inside the NPC quest list when pending.
  const origRenderNpc = renderNpc;
  renderNpc = function () {
    origRenderNpc();
    if (pendingTurnIn != null) {
      const q = GameData.questById(pendingTurnIn);
      if (q && q.itemChoices) {
        const choices = q.itemChoices.map(function (key) {
          const item = GameData.itemByKey(key);
          return '<button data-action="choose" data-choice="' + esc(key) + '">' +
            esc(item ? item.name : key) + '</button>';
        }).join(' ');
        const li = document.createElement('li');
        li.innerHTML = '<span class="quest-name">Choose a reward for ' + esc(q.name) + ':</span><br>' + choices;
        $('#npc-quest-list').appendChild(li);
      }
    }
  };

  // ---------- Init ----------

  async function init() {
    document.addEventListener('click', onClick);
    // Footer version (single source: js/version.js).
    $('#app-version').textContent = 'Idle WoW v' + (window.GAME_VERSION || '?');
    // Keep the Begin button in sync with the creation form.
    document.addEventListener('input', function (e) {
      if (e.target.id === 'create-name' || e.target.name === 'create-gender') {
        updateCreateValidity();
      }
    });
    try {
      DATA = await GameData.load();
    } catch (err) {
      document.querySelector('main').innerHTML =
        '<div class="fatal"><strong>Could not start the game.</strong><br>' + esc(err.message) + '</div>';
      return;
    }
    state = GameState.load();
    if (state) {
      // Stamp migrated fields (e.g. the v0.14.0 player.id) back to disk right
      // away — otherwise a reload before the next state change would assign a
      // fresh id and duplicate the character on the roster — and seed the
      // roster with the resumed character.
      GameState.save(state);
      const loc = GameData.locationById(state.player.location);
      log('Welcome back' + (loc ? ' to ' + loc.name + '.' : '.'));
    } else {
      state = GameState.newState();
      log('A new adventure awaits — choose your race, class, and name.');
      log('Talk to the people below, or fight the creatures of the valley.');
    }
    showView('location');
    // One-second idle tick: passive out-of-combat regen (v0.10.0; mana for
    // mages in v0.11.0) plus ore node respawn countdowns (location view
    // only). Regen runs on every non-combat view; buff `until` timestamps
    // survive reloads.
    setInterval(function () {
      if (combat) return;
      const r = Mechanics.regenTick(state.player);
      if (r.feedDone) {
        log('You finish your meal.');
        renderLog();
      }
      if (r.drinkDone) {
        log('You finish your drink.');
        renderLog();
      }
      if (r.healed > 0 || r.manaRestored > 0 || r.feedDone || r.drinkDone) {
        save();
        renderHeader();
      }
      if (view === 'location') { renderMobs(); renderNodes(); }
    }, 1000);
    // Fresh (or pre-class) saves must pick name, gender, race, and class first.
    if (!state.player.class) openCreation();
  }

  init();
})();