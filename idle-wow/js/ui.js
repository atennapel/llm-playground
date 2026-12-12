// ui.js — rendering + event wiring for all views. Re-renders from state.
// Combat is resolved instantly, then shown via a brief animated overlay
// (see docs/spec.md §2; respects prefers-reduced-motion).
(function () {
  const $ = function (sel) { return document.querySelector(sel); };

  let DATA = null;
  let state = null;
  let view = 'location';        // location | npc | questlog | inventory
  let currentNpcId = null;
  let pendingTurnIn = null;     // quest id awaiting a reward choice
  let logEntries = [];          // { text, cls }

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

  function log(text, cls) {
    logEntries.push({ text: text, cls: cls || '' });
    if (logEntries.length > 100) logEntries = logEntries.slice(-100);
  }

  function save() { GameState.save(state); }

  // ---------- Rendering ----------

  function renderHeader() {
    const p = state.player;
    $('#hdr-location').textContent = '— ' + DATA.location.name;
    $('#hdr-level').textContent = 'Lv ' + p.level;
    $('#hdr-hp').textContent = 'HP ' + p.hp + '/' + Mechanics.maxHp(p.level);
    $('#hdr-xp').textContent = 'XP ' + p.xp + '/' + Mechanics.xpNeeded(p.level);
    $('#hdr-money').textContent = fmtMoney(p.money);
  }

  function showView(name) {
    view = name;
    pendingTurnIn = null;
    ['location', 'npc', 'questlog', 'inventory'].forEach(function (v) {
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
    renderLog();
  }

  function renderLocation() {
    $('#loc-description').textContent = DATA.location.description;

    // People
    const npcList = $('#npc-list');
    npcList.innerHTML = DATA.npcs.map(function (n) {
      const title = n.title ? ' <span class="entity-meta">&lt;' + esc(n.title) + '&gt;</span>' : '';
      return '<li><span class="entity-name">' + esc(n.name) + title + '</span>' +
        '<button data-action="talk" data-id="' + n.wowheadId + '">Talk</button></li>';
    }).join('');

    // Creatures
    const mobList = $('#mob-list');
    mobList.innerHTML = DATA.mobs.map(function (m) {
      const lv = m.minLevel === m.maxLevel ? ('Lv ' + m.maxLevel) : ('Lv ' + m.minLevel + '–' + m.maxLevel);
      const react = m.react === 'neutral' ? ' <span class="entity-meta">(neutral)</span>' : '';
      return '<li><span class="entity-name">' + esc(m.name) + react + '</span>' +
        '<span class="entity-meta">' + lv + ' · HP ' + Mechanics.mobHealth(m) + '</span>' +
        '<button data-action="fight" data-id="' + m.wowheadId + '">Fight</button></li>';
    }).join('');

    // Exits
    const exits = $('#exits');
    exits.innerHTML = 'Exits: ' + DATA.location.exits.map(function (x) {
      return '<button disabled>' + esc(x.name) + ' (locked)</button>';
    }).join(' ');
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

  function renderNpc() {
    const npc = GameData.npcById(currentNpcId);
    if (!npc) { showView('location'); return; }
    $('#npc-name').textContent = npc.name;
    $('#npc-title').textContent = npc.title ? '<' + npc.title + '>' : '';
    $('#npc-dialogue').textContent = '“' + npc.dialogue + '”';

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
      : '<li class="quest-locked">No quests in progress. Talk to the people of Northshire Abbey.</li>';

    const done = state.completedQuests;
    const wrap = $('#questlog-completed-wrap');
    wrap.classList.toggle('hidden', done.length === 0);
    $('#questlog-completed-summary').textContent = 'Completed (' + done.length + ')';
    $('#questlog-completed').innerHTML = done.map(function (id) {
      const q = GameData.questById(id);
      return q ? '<li><span class="quest-name">' + esc(q.name) + '</span> <span class="quest-done">✓</span></li>' : '';
    }).join('');
  }

  function renderInventory() {
    const entries = Object.keys(state.player.inventory).filter(function (k) {
      return state.player.inventory[k] > 0;
    });
    const list = $('#inventory-list');
    list.innerHTML = entries.length
      ? entries.map(function (key) {
          const item = GameData.itemByKey(key);
          const name = item ? item.name : key;
          const tag = item && item.type === 'quest' ? ' <span class="entity-meta">[Quest]</span>' : '';
          const n = state.player.inventory[key];
          return '<li><span class="entity-name">' + esc(name) + tag + '</span>' +
            '<span class="entity-meta">×' + n + '</span></li>';
        }).join('')
      : '<li class="quest-locked">Your pack is empty.</li>';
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

  function doFight(mobId) {
    const mob = GameData.mobById(mobId);
    const p = state.player;
    const hpBefore = p.hp;
    const result = Mechanics.fight(mob, { level: p.level, hp: p.hp }, RNG);

    result.log.forEach(function (line) { log(line); });

    if (result.victory) {
      p.hp = result.playerHp;
      state.stats.kills += 1;

      // XP
      const xp = Mechanics.mobXp(mob, p.level);
      const levels = Mechanics.applyXp(p, xp);
      log('+' + xp + ' XP.', 'log-good');
      if (levels > 0) {
        log('Level up! You are now level ' + p.level + '.', 'log-level');
      }

      // Loot + money
      const loot = Mechanics.rollLoot(mob, RNG);
      if (loot.money > 0) {
        p.money += loot.money;
        log('You pick up ' + fmtMoney(loot.money) + '.', 'log-item');
      }
      for (const drop of loot.items) {
        p.inventory[drop.key] = (p.inventory[drop.key] || 0) + drop.count;
        const item = GameData.itemByKey(drop.key);
        log('Loot: ' + (item ? item.name : drop.key) + ' ×' + drop.count + '.', 'log-item');
        // Progress collect objectives.
        progressCollect(drop.key, drop.count);
      }

      // Progress kill objectives (one kill).
      progressKill(mob.wowheadId);
    } else if (result.died) {
      state.stats.defeats += 1;
      p.hp = Math.ceil(Mechanics.maxHp(p.level) * Mechanics.CONFIG.defeatHpFrac);
    } else {
      // Withdrew after max rounds — keep current HP.
      p.hp = result.playerHp;
    }

    save();
    showView('location');
    startCombat(mob, result, hpBefore);
  }

  // ---------- Combat overlay ----------

  const COMBAT_STEP_MS = 280; // time between feed lines
  let combatTimers = [];

  function clearCombatTimers() {
    combatTimers.forEach(clearTimeout);
    combatTimers = [];
  }

  function startCombat(mob, result, hpBefore) {
    const overlay = $('#combat-overlay');
    const feed = $('#combat-feed');
    const p = state.player;
    const pMax = Mechanics.maxHp(p.level);
    const mobMax = Mechanics.mobHealth(mob);

    $('#combat-title').textContent = 'You vs. ' + mob.name;
    $('#combat-mob-name').textContent = mob.name;
    $('#combat-player-hp').textContent = hpBefore + '/' + pMax;
    $('#combat-mob-hp').textContent = mobMax + '/' + mobMax;
    feed.innerHTML = '';

    const pBar = $('#combat-player-bar');
    const mBar = $('#combat-mob-bar');
    // Reset bars to 100% without animating backwards.
    pBar.style.transition = 'none';
    mBar.style.transition = 'none';
    pBar.style.width = '100%';
    mBar.style.width = '100%';
    overlay.classList.remove('hidden');

    const reduceMotion = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const lines = result.log.map(function (text) {
      return { text: text, cls: text.indexOf(' strikes you') !== -1 ? 'log-bad' : '' };
    });

    if (reduceMotion) {
      lines.forEach(function (l) { appendCombatLine(feed, l); });
      setCombatBars(result, pMax, mobMax);
      $('#combat-player-hp').textContent = Math.max(0, result.playerHp) + '/' + pMax;
      $('#combat-mob-hp').textContent = Math.max(0, result.mobHp) + '/' + mobMax;
      return;
    }

    // Animate the HP bars down over the same window as the feed.
    const total = lines.length * COMBAT_STEP_MS;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        pBar.style.transition = 'width ' + total + 'ms linear';
        mBar.style.transition = 'width ' + total + 'ms linear';
        pBar.style.width = Math.max(0, result.playerHp / pMax * 100) + '%';
        mBar.style.width = Math.max(0, result.mobHp / mobMax * 100) + '%';
      });
    });

    lines.forEach(function (l, i) {
      combatTimers.push(setTimeout(function () { appendCombatLine(feed, l); }, (i + 1) * COMBAT_STEP_MS));
    });
    // Update labels to final values when the animation ends.
    combatTimers.push(setTimeout(function () {
      $('#combat-player-hp').textContent = Math.max(0, result.playerHp) + '/' + pMax;
      $('#combat-mob-hp').textContent = Math.max(0, result.mobHp) + '/' + mobMax;
    }, total));
  }

  function appendCombatLine(feed, l) {
    const p = document.createElement('p');
    if (l.cls) p.className = l.cls;
    p.textContent = '> ' + l.text;
    feed.appendChild(p);
    feed.scrollTop = feed.scrollHeight;
  }

  function setCombatBars(result, pMax, mobMax) {
    $('#combat-player-bar').style.width = Math.max(0, result.playerHp / pMax * 100) + '%';
    $('#combat-mob-bar').style.width = Math.max(0, result.mobHp / mobMax * 100) + '%';
  }

  function endCombat() {
    clearCombatTimers();
    $('#combat-overlay').classList.add('hidden');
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
    state.quests[questId] = { state: 'active', progress: {} };
    log('Quest accepted: ' + q.name + '.', 'log-item');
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
    if (q.money > 0) {
      p.money += q.money;
      log('Reward: ' + fmtMoney(q.money) + '.', 'log-item');
    }
    if (choiceKey) {
      p.inventory[choiceKey] = (p.inventory[choiceKey] || 0) + 1;
      const item = GameData.itemByKey(choiceKey);
      log('Reward: ' + (item ? item.name : choiceKey) + '.', 'log-item');
    }
    const levels = Mechanics.applyXp(p, q.xp);
    log('Quest complete: ' + q.name + '! +' + q.xp + ' XP.', 'log-good');
    if (levels > 0) log('Level up! You are now level ' + p.level + '.', 'log-level');

    delete state.quests[q.id];
    state.completedQuests.push(q.id);
    pendingTurnIn = null;
    save();

    // If a reward choice was pending, re-render the NPC view to clear it.
    if (view === 'npc') renderNpc(); else render();
  }

  function rest() {
    const p = state.player;
    const max = Mechanics.maxHp(p.level);
    if (p.hp >= max) {
      log('You are already fully rested.');
      return;
    }
    p.hp = max;
    log('You rest at the abbey. HP restored to ' + max + '.');
    save();
    render();
  }

  function resetGame() {
    if (!window.confirm('Reset all progress? This cannot be undone.')) return;
    GameState.reset();
    state = GameState.newState();
    logEntries = [];
    currentNpcId = null;
    pendingTurnIn = null;
    clearCombatTimers();
    $('#combat-overlay').classList.add('hidden');
    log('A new adventure begins in Northshire Abbey.');
    showView('location');
  }

  // ---------- Event wiring ----------

  function onClick(e) {
    const btn = e.target.closest('button[data-action]');
    if (!btn || btn.disabled) return;
    const action = btn.dataset.action;

    if (action === 'reset') resetGame();
    else if (action === 'combatclose') endCombat();
    else if (action === 'talk') openNpc(Number(btn.dataset.id));
    else if (action === 'fight') doFight(Number(btn.dataset.id));
    else if (action === 'back') showView('location');
    else if (action === 'questlog') showView('questlog');
    else if (action === 'inventory') showView('inventory');
    else if (action === 'rest') rest();
    else if (action === 'accept') acceptQuest(Number(btn.dataset.quest));
    else if (action === 'turnin') turnInQuest(Number(btn.dataset.quest));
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
    try {
      DATA = await GameData.load();
    } catch (err) {
      document.querySelector('main').innerHTML =
        '<div class="fatal"><strong>Could not start the game.</strong><br>' + esc(err.message) + '</div>';
      return;
    }
    state = GameState.load();
    if (state) {
      log('Welcome back to Northshire Abbey.');
    } else {
      state = GameState.newState();
      log('You stand in Northshire Abbey, Elwynn Forest.');
      log('Talk to the people below, or fight the creatures of the valley.');
    }
    showView('location');
  }

  init();
})();