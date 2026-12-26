import {
  ELEMENTS,
  ELEMENT_CYCLE,
  BERRY_TECH_TYPES,
  TRAIT_LABELS,
  UNITS,
} from './data/w3x_data.js';
import { GameRenderer, ZONES, PLAYER_COLORS } from './engine/renderer.js';
import { GameSimulation } from './engine/simulation.js';
import { assets, getSpriteUrlForUnit } from './engine/assets.js';
import { sfx } from './engine/audio.js';

// Immediately preload all 3 painted backdrops + 64 transparent dark-fantasy 3D monster sprites!
assets.preload();

const LOBBY_NAMES = [
  { name: '你 (房主)', role: 'P1 · 你的赛道', me: true },
  { name: '暗影猎手', role: 'P2 · 你的右邻' },
  { name: '雷霆领主', role: 'P3 · AI' },
  { name: '霜寒领主', role: 'P4 · AI' },
  { name: '炎魔战神', role: 'P5 · AI' },
  { name: '虚空行者', role: 'P6 · AI' },
  { name: '龙骑士',   role: 'P7 · AI' },
  { name: '深渊术士', role: 'P8 · AI' },
  { name: '苍翠贤者', role: 'P9 · AI' },
  { name: '血刃统帅', role: 'P10 · 你的左邻' },
];

const MODE_LABELS = {
  survival: '生存模式',
  fast_duel: '极速决斗',
  duel: '标准决斗',
};

const MODE_SUMMARIES = {
  fast_duel: '初始 2500 金 · 开局 25 野生 · 25 波停薪 · 每波存款利息 2% · 左防右攻克隆淘汰',
  duel:      '初始 400 金 · 开局 15 野生 · 50 波停薪 · 每波存款利息 5% · 经典慢发育左防右攻',
  survival:  '初始 600 金 · 开局 25 野生 · 10% 高额利息 · 抵御越来越密集的野生大军波次挑战极限',
};

// App State
const lobbyConfig = {
  mode: 'fast_duel',
  income: 300,
  lives: 40,
  pace: 'average',
  trade: true,
  hunt: true,
};

let sim = null;
let renderer = null;
let rafId = null;
let lastTs = 0;
let broadcastTimeout = null;
let activeBerryEl = 'fire';

const viewState = {
  camMode: 'lane',      // 'lane' | 'plaza'
  viewLaneIdx: 0,       // 0..9
  selectedWildId: null,
  selectedOwnedId: null,
  draggingUid: null,
  dragMoved: false,
  lastTapWildId: null,
  lastTapTime: 0,
  lastTapOwnedId: null,
  lastTapOwnedTime: 0,
};

// ==================== DOM REFS ====================
const $ = id => document.getElementById(id);

function initLobby() {
  // Render 10 seat cards
  const topRow = $('seats-top');
  const botRow = $('seats-bottom');
  topRow.innerHTML = '';
  botRow.innerHTML = '';
  LOBBY_NAMES.forEach((s, i) => {
    const card = document.createElement('div');
    card.className = `seat-card${s.me ? ' me' : ''}`;
    card.innerHTML = `
      <div class="seat-badge" style="background:${PLAYER_COLORS[i]}">P${i + 1}</div>
      <div class="seat-name">${s.name}</div>
      <div class="seat-role">${s.role}</div>
    `;
    (i < 5 ? topRow : botRow).appendChild(card);
  });

  // Segmented config buttons
  document.querySelectorAll('.seg-row').forEach(row => {
    const key = row.dataset.config;
    row.querySelectorAll('.seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        sfx.click();
        row.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const val = btn.dataset.val;
        lobbyConfig[key] = (key === 'income' || key === 'lives') ? Number(val) : val;
        if (key === 'mode') {
          $('mode-summary').textContent = MODE_SUMMARIES[val];
        }
      });
    });
  });

  // Trade & Hunt switches
  const wireSwitch = (id, key) => {
    const btn = $(id);
    btn.addEventListener('click', () => {
      sfx.click();
      lobbyConfig[key] = !lobbyConfig[key];
      btn.classList.toggle('on', lobbyConfig[key]);
      btn.textContent = lobbyConfig[key] ? '开启 ON' : '关闭 OFF';
    });
  };
  wireSwitch('toggle-trade', 'trade');
  wireSwitch('toggle-hunt', 'hunt');

  $('btn-lobby-mute').addEventListener('click', toggleMute);
  $('btn-open-type-guide').addEventListener('click', () => {
    sfx.click();
    $('modal-types').classList.remove('hidden');
  });
  document.querySelector('#modal-types .drawer-close').addEventListener('click', () => {
    sfx.click();
    $('modal-types').classList.add('hidden');
  });
  $('btn-start-game').addEventListener('click', () => {
    sfx.click();
    startMatch();
  });
}

function toggleMute() {
  sfx.muted = !sfx.muted;
  const txt = sfx.muted ? '🔇' : '🔊';
  $('btn-lobby-mute').textContent = txt;
  $('btn-mute').textContent = txt;
}

// ==================== MATCH LIFECYCLE ====================

function startMatch() {
  $('lobby-screen').classList.remove('active');
  $('game-screen').classList.add('active');
  $('modal-gameover').classList.add('hidden');
  closeAllDrawers();
  hideWildPopup();

  viewState.camMode = 'lane';
  viewState.viewLaneIdx = 0;
  viewState.selectedWildId = null;
  viewState.selectedOwnedId = null;
  viewState.draggingUid = null;

  sim = new GameSimulation(lobbyConfig, {
    onBroadcast: showBroadcast,
    onHudDirty: () => syncAllHud(),
    onPhaseChange: phase => {
      if (phase === 'battle') {
        hideWildPopup();
        viewState.draggingUid = null;
      }
      syncAllHud();
    },
    onShake: amt => { if (renderer) renderer.triggerShake(amt); },
    onGameOver: showGameOver,
  });

  if (!renderer) {
    renderer = new GameRenderer($('game-canvas'), $('minimap-canvas'));
    window.addEventListener('resize', () => renderer && renderer.resize());
    wireGameControls();
  } else {
    renderer.resize();
  }

  $('btn-open-trade').style.display = sim.config.trade ? '' : 'none';
  $('btn-hunt-radar').style.display = sim.config.hunt ? '' : 'none';
  $('btn-speed').textContent = `${sim.speedMult}X`;

  syncAllHud();

  if (rafId) cancelAnimationFrame(rafId);
  lastTs = performance.now();
  rafId = requestAnimationFrame(gameLoop);
}

function gameLoop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  if (sim) {
    sim.update(dt);
    renderer.render(sim, viewState, dt);
    updateRealtimeClock();
  }
  rafId = requestAnimationFrame(gameLoop);
}

function updateRealtimeClock() {
  if (!sim) return;
  const sec = Math.max(0, Math.ceil(sim.timer));
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  $('hud-timer').textContent = `${mm}:${ss}`;

  // Keep Wild Popup anchored smoothly to moving wild creature!
  if (viewState.selectedWildId && viewState.camMode === 'lane' && viewState.viewLaneIdx === 0) {
    const w = sim.human.wilds.find(x => x.uid === viewState.selectedWildId);
    if (!w) {
      hideWildPopup();
    } else {
      positionWildPopup(w);
    }
  }
}

// ==================== HUD SYNCHRONIZATION ====================

function makeElBadge(elKey, rolePrefix = '') {
  const el = ELEMENTS[elKey] || ELEMENTS.normal;
  return `<span class="el-badge" style="background:${el.bg};color:${el.color}">${rolePrefix}${el.icon}${el.zh}</span>`;
}

function makeTraitChips(traits) {
  if (!traits || traits.length === 0) return '';
  return traits.map(t => {
    const info = TRAIT_LABELS[t];
    return info ? `<span class="trait-chip" style="color:${info.color}" title="${info.desc}">${info.zh}</span>` : '';
  }).join('');
}

function syncAllHud() {
  if (!sim) return;
  const h = sim.human;

  // Top-Left Wave & Phase
  $('hud-mode-wave').textContent = `${MODE_LABELS[sim.config.mode]} · 第${sim.wave}波`;
  const pb = $('hud-phase-badge');
  pb.textContent = sim.phase === 'battle' ? '交战中' : '备战';
  pb.className = `phase-badge ${sim.phase === 'battle' ? 'battle' : 'prep'}`;
  $('hud-income-cap').textContent = sim.wave > sim.incomeCapWave ? '已停薪' : `${sim.incomeCapWave}波停薪`;
  $('btn-skip-prep').style.display = sim.phase === 'prep' ? '' : 'none';

  // Top-Center Resources
  $('res-gold').textContent = h.gold.toLocaleString();
  $('res-interest').textContent = `+${sim.interestPct}%息`;
  $('res-berry').textContent = h.berry.toLocaleString();
  $('res-harvesters').textContent = `采果工×${h.harvesters}`;
  $('res-legend').textContent = `神兽 ${h.hasLegendary ? '1/1' : '0/1'}`;
  const activeCount = sim.phase === 'battle' ? h.clones.length : h.owned.length;
  $('res-army').textContent = `我军 ${activeCount} · 野生 ${h.wilds.length}`;

  // Finder label
  const f0 = h.finders[0] === 'random' ? '随机' : ELEMENTS[h.finders[0]].zh;
  const f1 = h.finders[1] === 'random' ? '随机' : ELEMENTS[h.finders[1]].zh;
  $('finder-btn-label').textContent = `搜寻: ${f0}/${f1}`;

  // Trade ready count badge
  if (sim.config.trade) {
    let readyCount = 0;
    for (const offer of sim.tradeOffers) {
      if (sim.findTradeMatch(h, offer.give)) readyCount++;
    }
    const badge = $('trade-ready-badge');
    badge.textContent = readyCount;
    badge.classList.toggle('hidden', readyCount === 0);
  }

  // Army evolvable count badge
  let evoReady = 0;
  for (const u of h.owned) {
    const nid = UNITS[u.typeId]?.next?.[0];
    if (nid && UNITS[nid] && h.gold >= UNITS[nid].cost) evoReady++;
  }
  const evoBadge = $('army-evo-badge');
  evoBadge.textContent = evoReady;
  evoBadge.classList.toggle('hidden', evoReady === 0 || sim.phase === 'battle');

  // Pokeball Hunt Radar & Minimap Ping
  const hasBall = Boolean(sim.config.hunt && sim.pokeball && sim.pokeball.active);
  $('minimap-ball-ping').classList.toggle('hidden', !hasBall);
  $('btn-hunt-radar').classList.toggle('active', hasBall);
  $('hunt-radar-label').textContent = hasBall ? '寻球猎手!' : '已捕获';

  // Camera buttons highlight & spectate banner
  const leftIdx = sim.getLeftNeighborIdx(0);
  const rightIdx = sim.getRightNeighborIdx(0);
  $('btn-cam-home').classList.toggle('active', viewState.camMode === 'lane' && viewState.viewLaneIdx === 0);
  $('btn-cam-left').classList.toggle('active', viewState.camMode === 'lane' && viewState.viewLaneIdx === leftIdx);
  $('btn-cam-right').classList.toggle('active', viewState.camMode === 'lane' && viewState.viewLaneIdx === rightIdx);
  $('btn-cam-plaza').classList.toggle('active', viewState.camMode === 'plaza');

  const spectatingOther = viewState.camMode === 'plaza' || viewState.viewLaneIdx !== 0;
  $('spectate-banner').classList.toggle('hidden', !spectatingOther);
  if (spectatingOther) {
    if (viewState.camMode === 'plaza') {
      $('spectate-text').textContent = '当前视角：中央遗迹广场（POKE MON & 共享交易亭）';
    } else {
      const vp = sim.players[viewState.viewLaneIdx];
      const rel = vp.idx === leftIdx ? '【你的左邻 · 来袭进攻源】' : (vp.idx === rightIdx ? '【你的右邻 · 我军压制目标】' : '【观战对手赛道】');
      $('spectate-text').textContent = `侦察 P${vp.idx + 1} ${vp.name} ${rel} · 兵力 ${vp.owned.length}`;
    }
  }

  // Left Scoreboard
  renderScoreboard(leftIdx, rightIdx);

  // Selected Owned Unit Command Dock
  renderSelectedUnitPanel();

  // Refresh open drawers live
  if (!$('drawer-army').classList.contains('hidden')) renderArmyDrawer();
  if (!$('drawer-trade').classList.contains('hidden')) renderTradeDrawer();
  if (!$('drawer-berry').classList.contains('hidden')) renderBerryDrawer();
  if (!$('drawer-finder').classList.contains('hidden')) renderFinderDrawer();
}

function renderScoreboard(leftIdx, rightIdx) {
  const list = $('scoreboard-list');
  list.innerHTML = '';
  for (const p of sim.players) {
    const row = document.createElement('div');
    const isViewing = viewState.camMode === 'lane' && viewState.viewLaneIdx === p.idx;
    row.className = `sb-row${p.isHuman ? ' me' : ''}${isViewing ? ' viewing' : ''}${p.dead ? ' dead' : ''}`;
    let relHtml = '';
    if (!p.isHuman && !p.dead && sim.config.mode !== 'survival') {
      if (p.idx === leftIdx) relHtml = `<span class="sb-rel left">攻我</span>`;
      else if (p.idx === rightIdx) relHtml = `<span class="sb-rel right">我攻</span>`;
    }
    row.innerHTML = `
      <span class="sb-dot" style="background:${PLAYER_COLORS[p.idx]}"></span>
      <span class="sb-name">P${p.idx + 1} ${p.name}</span>
      ${relHtml}
      <span class="sb-lives">${p.dead ? 'DEAD' : p.lives}</span>
    `;
    row.addEventListener('click', () => {
      sfx.click();
      setCamera('lane', p.idx);
    });
    list.appendChild(row);
  }
}

function renderSelectedUnitPanel() {
  const emptyEl = $('unit-empty-hint');
  const selEl = $('unit-selected-view');
  if (!viewState.selectedOwnedId || viewState.camMode !== 'lane' || viewState.viewLaneIdx !== 0) {
    emptyEl.classList.remove('hidden');
    selEl.classList.add('hidden');
    return;
  }
  const u = sim.human.owned.find(o => o.uid === viewState.selectedOwnedId);
  if (!u) {
    viewState.selectedOwnedId = null;
    emptyEl.classList.remove('hidden');
    selEl.classList.add('hidden');
    return;
  }
  emptyEl.classList.add('hidden');
  selEl.classList.remove('hidden');

  const def = UNITS[u.typeId];
  $('sel-portrait').src = getSpriteUrlForUnit(def);
  $('sel-name').textContent = `${def.legendary ? '★ ' : ''}${def.name} Lv.${def.lvl}`;
  $('sel-types').innerHTML = `${makeElBadge(def.atk, '攻:')}${makeElBadge(def.def, '防:')}`;
  const armor = sim._calcArmor(sim.human, def);
  $('sel-stats').textContent = `HP ${u.maxHp.toLocaleString()} · DPS ${def.dps} · 射程 ${def.range} · 护甲 ${armor}`;
  $('sel-traits').innerHTML = makeTraitChips(def.traits);

  const actCol = $('sel-actions');
  actCol.innerHTML = '';

  // Evolution / Level-Up buttons (supports branching evolutions + 1-tap Chain-Evolve Max!)
  for (const nid of def.next.slice(0, 3)) {
    const nd = UNITS[nid];
    if (!nd) continue;
    const btn = document.createElement('button');
    btn.className = 'uact-btn evo';
    btn.disabled = sim.human.gold < nd.cost || sim.phase === 'battle';
    btn.textContent = `进化 ${nd.name} Lv.${nd.lvl} (${nd.cost}G)`;
    btn.addEventListener('click', () => sim.evolveOwned(u.uid, nid));
    actCol.appendChild(btn);
  }
  if (def.next.length === 1) {
    const nd = UNITS[def.next[0]];
    if (nd && nd.next.length > 0) {
      const btnMax = document.createElement('button');
      btnMax.className = 'uact-btn evo';
      btnMax.disabled = sim.human.gold < nd.cost || sim.phase === 'battle';
      btnMax.textContent = '⚡ 连升到底';
      btnMax.addEventListener('click', () => sim.evolveOwnedMax(u.uid, false));
      actCol.appendChild(btnMax);
    }
  }

  // Sell for 85% Gold
  const sellGold = Math.max(8, Math.floor(u.invested * 0.85));
  const btnSell = document.createElement('button');
  btnSell.className = 'uact-btn sell';
  btnSell.disabled = sim.phase === 'battle';
  btnSell.textContent = `出售 +${sellGold}G`;
  btnSell.addEventListener('click', () => {
    sim.sellOwned(u.uid, false);
    viewState.selectedOwnedId = null;
    syncAllHud();
  });
  actCol.appendChild(btnSell);

  // Convert for 50% Berry (exact A01L skill!)
  const sellBerry = Math.max(5, Math.floor(u.invested * 0.5));
  const btnBerry = document.createElement('button');
  btnBerry.className = 'uact-btn berry';
  btnBerry.disabled = sim.phase === 'battle';
  btnBerry.textContent = `换树果 +${sellBerry}`;
  btnBerry.addEventListener('click', () => {
    sim.sellOwned(u.uid, true);
    viewState.selectedOwnedId = null;
    syncAllHud();
  });
  actCol.appendChild(btnBerry);
}

// ==================== DRAWERS ====================

function closeAllDrawers() {
  ['drawer-army', 'drawer-trade', 'drawer-berry', 'drawer-finder'].forEach(id => $(id).classList.add('hidden'));
  ['btn-open-army', 'btn-open-trade', 'btn-open-berry', 'btn-open-finder'].forEach(id => $(id).classList.remove('active'));
}

function toggleDrawer(drawerId, btnId, renderFn) {
  const el = $(drawerId);
  const wasHidden = el.classList.contains('hidden');
  closeAllDrawers();
  if (wasHidden) {
    el.classList.remove('hidden');
    $(btnId).classList.add('active');
    renderFn();
  }
}

function renderArmyDrawer() {
  const h = sim.human;
  const list = $('army-group-list');
  list.innerHTML = '';

  // Update reserve toggle label
  $('btn-army-reserve').textContent = h.gold >= 0 ? `留息: ${sim.goldReserve}G` : '留息: 0G';

  // Left-neighbor elemental threat counter hint!
  const threats = sim.getThreatSummary();
  if (threats.length > 0) {
    const summary = threats.map(t => {
      const defEl = ELEMENTS[t.el] || ELEMENTS.normal;
      const idx = ELEMENT_CYCLE.indexOf(t.el);
      const counterEl = idx >= 0 ? ELEMENTS[ELEMENT_CYCLE[(idx + 6) % 7]] : null;
      return `${defEl.icon}${defEl.zh}×${t.count}${counterEl ? `(用${counterEl.zh}克)` : ''}`;
    }).join(' · ');
    $('army-threat-bar').textContent = `左邻来袭主力：${summary}`;
  } else {
    $('army-threat-bar').textContent = `当前出战 ${h.owned.length} 只 · 同类已自动合并，单手批量秒升`;
  }

  if (h.owned.length === 0) {
    list.innerHTML = `<div style="padding:20px;text-align:center;color:#8c9db5;font-size:12px;">暂无出战精灵，请先点击上方野生区精灵进行捕捉！</div>`;
    return;
  }

  // Group identical species+level units so late-game 30+ armies condense into crisp batch-upgrade cards!
  const groups = new Map();
  for (const u of h.owned) {
    if (!groups.has(u.typeId)) groups.set(u.typeId, []);
    groups.get(u.typeId).push(u);
  }

  const sorted = [...groups.entries()].sort((a, b) => {
    const da = UNITS[a[0]], db = UNITS[b[0]];
    const evoA = da.next[0] && h.gold >= (UNITS[da.next[0]]?.cost || 999999) ? 1 : 0;
    const evoB = db.next[0] && h.gold >= (UNITS[db.next[0]]?.cost || 999999) ? 1 : 0;
    if (evoA !== evoB) return evoB - evoA;
    return ((db.legendary ? 10000 : 0) + db.lvl * 10 + b[1].length) - ((da.legendary ? 10000 : 0) + da.lvl * 10 + a[1].length);
  });

  for (const [typeId, arr] of sorted) {
    const def = UNITS[typeId];
    const nid = def.next[0];
    const nd = nid ? UNITS[nid] : null;
    const canOne = Boolean(nd && h.gold >= nd.cost && sim.phase === 'prep');
    const batchCost = nd ? nd.cost * arr.length : 0;
    const card = document.createElement('div');
    card.className = `army-card${canOne ? ' can-evo' : ''}`;
    card.innerHTML = `
      <div class="trade-card-main">
        <div class="portrait-frame mini"><img src="${getSpriteUrlForUnit(def)}" alt="${def.name}" /></div>
        <div class="trade-card-left">
          <div class="trade-target">
            <span>${def.legendary ? '★' : ''}${def.name} Lv.${def.lvl}</span>
            ${arr.length > 1 ? `<span class="army-count-pill">×${arr.length}</span>` : ''}
            ${makeElBadge(def.atk)}
          </div>
          <div class="trade-need">HP ${def.hp.toLocaleString()} · DPS ${def.dps} · ${nd ? `下阶 ${nd.name} Lv.${nd.lvl}` : '已满阶'}</div>
        </div>
      </div>
      <div class="army-card-btns">
        <div class="army-btn-row">
          ${nd ? `<button class="mini-gold-btn btn-up-one" ${canOne ? '' : 'disabled'}>升1只 ${nd.cost}G</button>` : '<span class="muted-tag">MAX</span>'}
          ${nd && arr.length > 1 ? `<button class="mini-gold-btn btn-up-all" ${canOne ? '' : 'disabled'}>全升×${arr.length} (${batchCost}G)</button>` : ''}
        </div>
        ${nd && nd.next.length > 0 ? `<button class="mini-steel-btn btn-up-max" ${canOne ? '' : 'disabled'}>单只连升到底</button>` : ''}
      </div>
    `;
    const bOne = card.querySelector('.btn-up-one');
    if (bOne) bOne.addEventListener('click', () => sim.evolveOwned(arr[0].uid, nid));
    const bAll = card.querySelector('.btn-up-all');
    if (bAll) bAll.addEventListener('click', () => sim.evolveGroupByType(typeId, nid));
    const bMax = card.querySelector('.btn-up-max');
    if (bMax) bMax.addEventListener('click', () => sim.evolveOwnedMax(arr[0].uid, false));
    list.appendChild(card);
  }
}

function renderTradeDrawer() {
  const list = $('trade-slots-list');
  list.innerHTML = '';
  const atBtn = $('btn-auto-trade');
  atBtn.classList.toggle('on', sim.autoTrade);
  atBtn.textContent = sim.autoTrade ? '自动交易 -ta ON' : '自动交易 -ta OFF';

  sim.tradeOffers.forEach((offer, idx) => {
    const targetDef = UNITS[offer.getId];
    if (!targetDef) return;
    const match = sim.findTradeMatch(sim.human, offer.give);
    const ready = Boolean(match) && sim.phase === 'prep';
    const card = document.createElement('div');
    card.className = `trade-card${match ? ' ready' : ''}`;
    card.innerHTML = `
      <div class="trade-card-main">
        <div class="portrait-frame mini"><img src="${getSpriteUrlForUnit(targetDef)}" alt="${targetDef.name}" /></div>
        <div class="trade-card-left">
          <div class="trade-target">
            <span>#${idx + 1} ${targetDef.name} Lv.${targetDef.lvl}</span>
            ${offer.isLegend ? '<span class="legend-star">★神兽</span>' : ''}
            ${makeElBadge(targetDef.atk)}
          </div>
          <div class="trade-need">需要持有：<b>${offer.giveZh}</b>（${offer.give}）· DPS ${targetDef.dps}</div>
        </div>
      </div>
      <button class="trade-btn${ready ? ' ready' : ''}" ${ready ? '' : 'disabled'}>
        ${match ? (sim.phase === 'prep' ? '立即交易' : '波间可换') : '未拥有'}
      </button>
    `;
    const btn = card.querySelector('.trade-btn');
    if (ready) {
      btn.addEventListener('click', () => sim.executeTrade(idx));
    }
    list.appendChild(card);
  });
}

function renderBerryDrawer() {
  const h = sim.human;
  $('berry-harvester-count').textContent = `${h.harvesters} / 6`;
  const hireBtn = $('btn-hire-harvester');
  hireBtn.disabled = h.harvesters >= 6 || h.gold < 500;
  hireBtn.textContent = h.harvesters >= 6 ? '已满编' : '雇佣 (500G)';

  const tabs = $('berry-el-tabs');
  tabs.innerHTML = '';
  for (const elKey of ELEMENT_CYCLE) {
    const el = ELEMENTS[elKey];
    const b = document.createElement('button');
    b.className = `bel-tab${activeBerryEl === elKey ? ' active' : ''}`;
    b.textContent = el.zh;
    b.addEventListener('click', () => {
      sfx.click();
      activeBerryEl = elKey;
      renderBerryDrawer();
    });
    tabs.appendChild(b);
  }

  const list = $('berry-tech-list');
  list.innerHTML = '';
  const elInfo = ELEMENTS[activeBerryEl];
  for (const t of BERRY_TECH_TYPES) {
    const curLvl = h.tech[activeBerryEl][t.key];
    const maxed = curLvl >= t.maxLvl;
    const cost = t.baseCost + curLvl * t.stepCost;
    const card = document.createElement('div');
    card.className = 'tech-card';
    card.innerHTML = `
      <div>
        <div class="tech-name" style="color:${elInfo.color}">${elInfo.icon} ${elInfo.zh} · ${t.zh} (Lv.${curLvl}/${t.maxLvl})</div>
        <div class="tech-desc">${t.desc}</div>
      </div>
      <button class="mini-gold-btn" ${maxed || h.berry < cost ? 'disabled' : ''}>
        ${maxed ? '已满级' : `升级 (${cost}树果)`}
      </button>
    `;
    const btn = card.querySelector('button');
    if (!maxed) btn.addEventListener('click', () => sim.upgradeBerryTech(activeBerryEl, t.key));
    list.appendChild(card);
  }
}

function renderFinderDrawer() {
  const options = ['random', ...ELEMENT_CYCLE];
  for (let slot = 0; slot < 2; slot++) {
    const grid = $(`finder-slot-${slot}`);
    grid.innerHTML = '';
    for (const opt of options) {
      const label = opt === 'random' ? '🎲 随机' : `${ELEMENTS[opt].icon} ${ELEMENTS[opt].zh}`;
      const btn = document.createElement('button');
      btn.className = `finder-el-btn${sim.human.finders[slot] === opt ? ' active' : ''}`;
      btn.textContent = label;
      btn.addEventListener('click', () => {
        sim.setFinderType(slot, opt);
        renderFinderDrawer();
      });
      grid.appendChild(btn);
    }
  }
}

// ==================== WILD POPUP ====================

function showWildPopup(w) {
  viewState.selectedWildId = w.uid;
  viewState.selectedOwnedId = null;
  const def = UNITS[w.typeId];
  $('wp-portrait').src = getSpriteUrlForUnit(def);
  $('wp-name').textContent = `${def.legendary ? '★ ' : ''}${def.name}`;
  $('wp-types').innerHTML = `${makeElBadge(def.atk)}${def.def !== def.atk ? makeElBadge(def.def, '防') : ''}`;
  $('wp-stats').textContent = `HP ${def.hp} · DPS ${def.dps} · 射程 ${def.range}`;
  $('wp-traits').innerHTML = makeTraitChips(def.traits);

  const catchBtn = $('btn-catch-wild');
  const legendBlocked = def.legendary && sim.human.hasLegendary;
  catchBtn.disabled = legendBlocked || sim.human.gold < def.catchCost;
  catchBtn.textContent = legendBlocked
    ? '神兽已达上限'
    : `捕捉 ${def.catchCost}G (${def.catchRate}%)`;

  $('wild-popup').classList.remove('hidden');
  positionWildPopup(w);
  syncAllHud();
}

function positionWildPopup(w) {
  const pop = $('wild-popup');
  const pt = renderer.worldToScreen(w.x, w.y);
  const pw = pop.offsetWidth || 224;
  const ph = pop.offsetHeight || 110;
  let left = pt.x - pw * 0.5;
  let top = pt.y - ph - 26;
  if (top < 66) top = pt.y + 28;
  left = Math.max(176, Math.min(window.innerWidth - pw - 165, left));
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function hideWildPopup() {
  viewState.selectedWildId = null;
  $('wild-popup').classList.add('hidden');
}

// ==================== CAMERA & POINTER INTERACTION ====================

function setCamera(camMode, laneIdx = 0) {
  viewState.camMode = camMode;
  if (camMode === 'lane') viewState.viewLaneIdx = laneIdx;
  hideWildPopup();
  if (camMode !== 'lane' || laneIdx !== 0) viewState.selectedOwnedId = null;
  syncAllHud();
}

function wireGameControls() {
  // Top buttons
  $('btn-skip-prep').addEventListener('click', () => { sfx.click(); sim.skipPrep(); });
  $('btn-speed').addEventListener('click', () => {
    sfx.click();
    sim.speedMult = sim.speedMult === 1 ? 2 : (sim.speedMult === 2 ? 3 : 1);
    $('btn-speed').textContent = `${sim.speedMult}X`;
  });
  $('btn-mute').addEventListener('click', toggleMute);
  $('btn-type-chart').addEventListener('click', () => {
    sfx.click();
    $('modal-types').classList.remove('hidden');
  });
  $('btn-back-lobby').addEventListener('click', () => {
    sfx.click();
    if (rafId) cancelAnimationFrame(rafId);
    $('game-screen').classList.remove('active');
    $('lobby-screen').classList.add('active');
  });

  // Camera Quick Buttons
  $('btn-cam-home').addEventListener('click', () => { sfx.click(); setCamera('lane', 0); });
  $('btn-cam-left').addEventListener('click', () => { sfx.click(); setCamera('lane', sim.getLeftNeighborIdx(0)); });
  $('btn-cam-right').addEventListener('click', () => { sfx.click(); setCamera('lane', sim.getRightNeighborIdx(0)); });
  $('btn-cam-plaza').addEventListener('click', () => { sfx.click(); setCamera('plaza'); });
  $('btn-return-home').addEventListener('click', () => { sfx.click(); setCamera('lane', 0); });

  // Minimap Click Navigation
  $('minimap-canvas').addEventListener('pointerdown', e => {
    const rect = e.target.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * e.target.width;
    const my = ((e.clientY - rect.top) / rect.height) * e.target.height;
    const target = renderer.minimapClickToTarget(mx, my);
    sfx.click();
    setCamera(target.camMode, target.viewLaneIdx || 0);
  });

  // Bottom Left Drawer Buttons
  $('btn-open-army').addEventListener('click', () => { sfx.click(); toggleDrawer('drawer-army', 'btn-open-army', renderArmyDrawer); });
  $('btn-open-finder').addEventListener('click', () => { sfx.click(); toggleDrawer('drawer-finder', 'btn-open-finder', renderFinderDrawer); });
  $('btn-open-berry').addEventListener('click', () => { sfx.click(); toggleDrawer('drawer-berry', 'btn-open-berry', renderBerryDrawer); });
  $('btn-open-trade').addEventListener('click', () => { sfx.click(); toggleDrawer('drawer-trade', 'btn-open-trade', renderTradeDrawer); });
  $('btn-quick-catch-hint').addEventListener('click', () => { sim.evolveAllAffordable('weakest'); });
  $('btn-quick-carry').addEventListener('click', () => { sim.evolveAllAffordable('carry'); });
  $('btn-auto-arrange').addEventListener('click', () => { sim.autoArrangeFormation(); });

  // Army Drawer Toolbar
  $('btn-army-weakest').addEventListener('click', () => { sim.evolveAllAffordable('weakest'); });
  $('btn-army-carry').addEventListener('click', () => { sim.evolveAllAffordable('carry'); });
  $('btn-army-arrange').addEventListener('click', () => { sim.autoArrangeFormation(); });
  $('btn-army-reserve').addEventListener('click', () => {
    sfx.click();
    const steps = [0, 1000, 2000, 3000, 5000];
    const nextIdx = (steps.indexOf(sim.goldReserve) + 1) % steps.length;
    sim.goldReserve = steps[nextIdx];
    renderArmyDrawer();
  });

  // Drawer internal actions
  $('btn-auto-trade').addEventListener('click', () => {
    sfx.click();
    sim.autoTrade = !sim.autoTrade;
    renderTradeDrawer();
  });
  $('btn-hire-harvester').addEventListener('click', () => sim.hireHarvester());

  // Wild Popup actions
  $('btn-catch-wild').addEventListener('click', () => {
    if (!viewState.selectedWildId) return;
    sim.catchWild(viewState.selectedWildId);
    hideWildPopup();
  });
  $('btn-rock-wild').addEventListener('click', () => {
    if (!viewState.selectedWildId) return;
    sim.throwRock(viewState.selectedWildId);
    hideWildPopup();
  });

  // Pokeball Hunt Radar Button: jumps camera straight to the zone hiding the Pokeball & reveals its crimson reticle!
  $('btn-hunt-radar').addEventListener('click', () => {
    if (!sim.pokeball || !sim.pokeball.active) {
      showBroadcast('本回合精灵球已被捕获，请等待下一波刷新！');
      return;
    }
    sfx.click();
    sim.pokeball.revealed = true;
    if (sim.pokeball.zone === 'plaza') {
      setCamera('plaza');
    } else {
      const idx = parseInt(sim.pokeball.zone.replace('lane_', ''), 10) || 0;
      setCamera('lane', idx);
    }
    showBroadcast('🎯 雷达锁定隐藏精灵球所在区域！快点击红圈捕获它！');
  });

  // Close buttons for drawers & modals
  document.querySelectorAll('.drawer-close').forEach(btn => {
    btn.addEventListener('click', () => {
      sfx.click();
      const targetId = btn.dataset.close;
      $(targetId).classList.add('hidden');
      if (targetId.startsWith('drawer-')) closeAllDrawers();
    });
  });

  // Game Over actions
  $('btn-go-remake').addEventListener('click', () => { sfx.click(); startMatch(); });
  $('btn-go-lobby').addEventListener('click', () => {
    sfx.click();
    $('modal-gameover').classList.add('hidden');
    $('game-screen').classList.remove('active');
    $('lobby-screen').classList.add('active');
  });

  // Keyboard shortcut: Up Arrow = Pokeball Radar (classic WC3 tribute!)
  window.addEventListener('keydown', e => {
    if (!sim || !$('game-screen').classList.contains('active')) return;
    if (e.key === 'ArrowUp' && sim.pokeball && sim.pokeball.active) {
      $('btn-hunt-radar').click();
    }
  });

  // ==================== CANVAS POINTER / TOUCH INTERACTION ====================
  const canvas = $('game-canvas');

  canvas.addEventListener('pointerdown', e => {
    if (!sim) return;
    const pt = renderer.screenToWorld(e.clientX, e.clientY);

    // 1. Check Hidden Pokeball click FIRST (works in Plaza OR any Lane!)
    if (sim.pokeball && sim.pokeball.active) {
      const inZone = (viewState.camMode === 'plaza' && sim.pokeball.zone === 'plaza') ||
                     (viewState.camMode === 'lane' && sim.pokeball.zone === `lane_${viewState.viewLaneIdx}`);
      if (inZone && Math.hypot(pt.x - sim.pokeball.x, pt.y - sim.pokeball.y) <= 36) {
        sim.claimPokeballByHuman();
        return;
      }
    }

    // Only own lane allows unit interaction
    if (viewState.camMode !== 'lane' || viewState.viewLaneIdx !== 0) return;

    // 2. Check Pokemon Finder Totems click inside Wild Pen
    for (let i = 0; i < 2; i++) {
      const t = ZONES.totems[i];
      if (Math.hypot(pt.x - t.x, pt.y - t.y) <= 34) {
        sfx.click();
        toggleDrawer('drawer-finder', 'btn-open-finder', renderFinderDrawer);
        return;
      }
    }

    // 3. Check Wild Pokemon tap inside Upper Pen
    let bestWild = null;
    let bestWDist = 38;
    for (const w of sim.human.wilds) {
      const d = Math.hypot(pt.x - w.x, pt.y - w.y);
      if (d < bestWDist) {
        bestWDist = d;
        bestWild = w;
      }
    }
    if (bestWild) {
      const now = performance.now();
      // Double-tap a wild Pokemon for instant fast capture!
      if (viewState.lastTapWildId === bestWild.uid && now - viewState.lastTapTime < 360) {
        viewState.lastTapWildId = null;
        sim.catchWild(bestWild.uid);
        hideWildPopup();
      } else {
        viewState.lastTapWildId = bestWild.uid;
        viewState.lastTapTime = now;
        sfx.click();
        showWildPopup(bestWild);
      }
      return;
    }

    // 4. Check Owned Pokemon tap/drag inside Lower Battle Arena (during Prep)
    if (sim.phase === 'prep') {
      let bestOwned = null;
      let bestODist = 40;
      for (const u of sim.human.owned) {
        const d = Math.hypot(pt.x - u.x, pt.y - u.y);
        if (d < bestODist) {
          bestODist = d;
          bestOwned = u;
        }
      }
      if (bestOwned) {
        const now = performance.now();
        // Double-tap owned Pokemon on battlefield to fast-evolve 1 stage!
        if (viewState.lastTapOwnedId === bestOwned.uid && now - viewState.lastTapOwnedTime < 360) {
          viewState.lastTapOwnedId = null;
          const nid = UNITS[bestOwned.typeId]?.next?.[0];
          if (nid) sim.evolveOwned(bestOwned.uid, nid);
        } else {
          viewState.lastTapOwnedId = bestOwned.uid;
          viewState.lastTapOwnedTime = now;
          sfx.click();
        }
        hideWildPopup();
        viewState.selectedOwnedId = bestOwned.uid;
        viewState.draggingUid = bestOwned.uid;
        viewState.dragMoved = false;
        syncAllHud();
        return;
      }
    }

    // Clicked empty ground -> dismiss popups/selection
    hideWildPopup();
    viewState.selectedOwnedId = null;
    syncAllHud();
  });

  canvas.addEventListener('pointermove', e => {
    if (!sim || !viewState.draggingUid || sim.phase !== 'prep') return;
    const u = sim.human.owned.find(o => o.uid === viewState.draggingUid);
    if (!u) return;
    const pt = renderer.screenToWorld(e.clientX, e.clientY);
    u.x = Math.max(ZONES.battleLeft + 26, Math.min(ZONES.battleRight - 26, pt.x));
    u.y = Math.max(ZONES.battleTop + 20, Math.min(ZONES.battleBottom - 16, pt.y));
    viewState.dragMoved = true;
  });

  const endDrag = () => {
    viewState.draggingUid = null;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
}

// ==================== BANNERS & GAME OVER ====================

function showBroadcast(msg) {
  const el = $('broadcast-banner');
  el.textContent = msg;
  el.classList.remove('hidden');
  if (broadcastTimeout) clearTimeout(broadcastTimeout);
  broadcastTimeout = setTimeout(() => el.classList.add('hidden'), 4200);
}

function showGameOver(won, rank) {
  $('go-title').textContent = won ? '🏆 荣耀夺冠 · 唯一幸存者！' : `☠ 防线陷落 · 第 ${rank} 名`;
  $('go-desc').textContent = won
    ? `你在【${MODE_LABELS[sim.config.mode]}】中击败了全部对手，坚守至第 ${sim.wave} 波！`
    : `你在第 ${sim.wave} 波防线崩溃，调整属性克制、前排自爆/肉盾比例或交易阵容再来挑战！`;
  $('go-stats').innerHTML = `
    <div class="go-stat-box"><div class="go-stat-val">第 ${sim.wave} 波</div><div class="go-stat-lbl">坚持波次</div></div>
    <div class="go-stat-box"><div class="go-stat-val">${sim.totalCaught} 只</div><div class="go-stat-lbl">累计捕获</div></div>
    <div class="go-stat-box"><div class="go-stat-val">${sim.pokeballsFound} 球 / ${sim.totalTrades} 换</div><div class="go-stat-lbl">寻球 / 交易</div></div>
  `;
  $('modal-gameover').classList.remove('hidden');
}

// Boot
initLobby();
