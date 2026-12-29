import {
  ELEMENTS,
  ELEMENT_CYCLE,
  ROW_INFO,
  BERRY_TECH_TYPES,
  CODEX_FAMILIES,
  UNITS,
} from './data/creatures.js';
import {
  GameRenderer,
  ZONES,
  PLAZA_PEDESTALS,
  PLAZA_HEX_CENTER,
  PLAYER_COLORS,
} from './engine/renderer.js';
import { GameSimulation } from './engine/simulation.js';
import { assets, getSpriteUrlForUnit } from './engine/assets.js';
import { sfx } from './engine/audio.js';

// Preload all 3 dark-fantasy backdrops & 60 original 3D sprites
assets.preload();

function initTelegramMiniApp() {
  const tg = window.Telegram?.WebApp;
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
    if (tg.setHeaderColor) tg.setHeaderColor('#0a0f16');
    if (tg.setBackgroundColor) tg.setBackgroundColor('#070b10');
    const u = tg.initDataUnsafe?.user;
    if (u && u.first_name) {
      const nameEl = document.getElementById('home-player-name');
      if (nameEl) nameEl.textContent = u.first_name.slice(0, 14);
    }
  } catch { /* ignore outside Telegram */ }
}

const LOBBY_NAMES = [
  { name: '我方', role: 'P1 你的赛道', me: true },
  { name: '暗影猎手', role: 'P2 右邻' },
  { name: '雷霆领主', role: 'P3 AI' },
  { name: '霜寒领主', role: 'P4 AI' },
  { name: '炎魔战神', role: 'P5 AI' },
  { name: '虚空行者', role: 'P6 AI' },
  { name: '苍龙骑士', role: 'P7 AI' },
  { name: '深渊术士', role: 'P8 AI' },
  { name: '苍翠贤者', role: 'P9 AI' },
  { name: '血刃统帅', role: 'P10 左邻' },
];

const MODE_LABELS = {
  survival: '无尽生存',
  fast_duel: '极速决斗',
  duel: '标准决斗',
};

const PACE_LABELS = {
  slow: '慢速',
  average: '标准节奏',
  fast: '极速',
  super_fast: '超快',
};

const MODE_SUMMARIES = {
  fast_duel: '极速决斗 · 初始2500金 · 16~24G全场可抓 · 第4波霸主苏醒 · 3%利息',
  duel:      '标准决斗 · 初始650金 · 15野生 · 第5波霸主苏醒 · 5%利息',
  survival:  '无尽生存 · 初始850金 · 25野生 · 10%高额利息 · 极限扛波',
};

const lobbyConfig = {
  mode: 'fast_duel',
  income: 300,
  lives: 40,
  pace: 'average',
  megaAltar: true,
  hunt: true,
};

let sim = null;
let renderer = null;
let rafId = null;
let lastTs = 0;
let broadcastTimeout = null;
let activeBerryEl = 'fire';
let activeCodexFilter = 'all';

const viewState = {
  camMode: 'lane',
  viewLaneIdx: 0,
  selectedWildId: null,
  selectedOwnedId: null,
  draggingUid: null,
  dragMoved: false,
  lastTapWildId: null,
  lastTapTime: 0,
  lastTapOwnedId: null,
  lastTapOwnedTime: 0,
};

const $ = id => document.getElementById(id);

// ==================== 1. HOME SCREEN & SHARED MODALS ====================

function updateHomeSummary() {
  const txt = `收入${lobbyConfig.income} · ${lobbyConfig.lives}命 · ${PACE_LABELS[lobbyConfig.pace]} · ${lobbyConfig.megaAltar ? '超进祭坛开' : '超进祭坛关'} · ${lobbyConfig.hunt ? '寻蛋开' : '寻蛋关'}`;
  $('home-rules-summary').textContent = txt;
  $('mode-summary').textContent = MODE_SUMMARIES[lobbyConfig.mode];
}

function makeElBadge(elKey, prefix = '') {
  const el = ELEMENTS[elKey] || ELEMENTS.normal;
  return `<span class="el-badge" style="background:${el.bg};color:${el.color}">${prefix}${el.icon}${el.zh}</span>`;
}

function makeRowBadge(rowKey, roleTag = '') {
  const r = ROW_INFO[rowKey] || ROW_INFO.mid;
  return `<span class="row-pill" style="color:${r.color};border-color:${r.color}55;background:${r.color}18">${r.icon} ${r.label}</span>`
    + (roleTag ? `<span class="role-tag-pill">${roleTag}</span>` : '');
}

function makePassiveBadge(def) {
  if (!def.passiveName) return '';
  if (def.isMega) {
    return `<span class="passive-pill mega">${def.passiveIcon} 超·${def.passiveName}</span>`;
  }
  if (def.passiveTier >= 1) {
    return `<span class="passive-pill">${def.passiveIcon} ${def.passiveName}${def.passiveTier >= 2 ? ' MAX' : ''}</span>`;
  }
  return `<span class="passive-pill locked">🔒 2阶觉醒:${def.passiveName}</span>`;
}

function renderCodexModal() {
  const tabs = $('codex-filter-tabs');
  tabs.innerHTML = '';
  const filters = [
    { key: 'all', label: `全部(${CODEX_FAMILIES.length})` },
    { key: 'legend', label: '★神兽/限定' },
    ...ELEMENT_CYCLE.map(k => ({ key: k, label: `${ELEMENTS[k].icon}${ELEMENTS[k].zh}` })),
  ];
  for (const f of filters) {
    const b = document.createElement('button');
    b.className = `bel-tab${activeCodexFilter === f.key ? ' active' : ''}`;
    b.textContent = f.label;
    b.addEventListener('click', () => {
      sfx.click();
      activeCodexFilter = f.key;
      renderCodexModal();
    });
    tabs.appendChild(b);
  }

  const list = $('codex-list');
  list.innerHTML = '';
  const items = CODEX_FAMILIES.filter(u => {
    if (activeCodexFilter === 'all') return true;
    if (activeCodexFilter === 'legend') return u.legendary || u.relicOnly || u.semiLegendary;
    return u.atk === activeCodexFilter;
  });

  for (const u of items) {
    const chain = [];
    let cur = u;
    while (cur) {
      chain.push(`${cur.name}(Lv.${cur.lvl})`);
      cur = cur.next?.[0] ? UNITS[cur.next[0]] : null;
    }
    const megaDef = u.familyMegaId ? UNITS[u.familyMegaId] : null;
    if (megaDef) chain.push(`🌟${megaDef.name}(祭坛免费超进)`);

    const card = document.createElement('div');
    card.className = `codex-card${u.legendary ? ' legend' : ''}`;
    card.innerHTML = `
      <div class="portrait-frame small"><img src="${getSpriteUrlForUnit(u)}" alt="" /></div>
      <div class="codex-info">
        <div class="codex-head">
          <span class="codex-name">${u.legendary ? '★' : ''}${u.name} (${u.catchCost}G)</span>
          ${makeElBadge(u.atk)}
          ${makeRowBadge(u.row, u.roleTag)}
        </div>
        <div class="codex-skill"><b>${u.passiveIcon} 被动【${u.passiveName}】</b>${u.passiveDesc}</div>
        <div class="codex-chain">超进路线：${chain.join(' → ')}</div>
      </div>
    `;
    list.appendChild(card);
  }
}

function initLobby() {
  initTelegramMiniApp();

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

  document.querySelectorAll('.mode-card').forEach(btn => {
    btn.addEventListener('click', () => {
      sfx.click();
      document.querySelectorAll('.mode-card').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      lobbyConfig.mode = btn.dataset.val;
      updateHomeSummary();
    });
  });

  document.querySelectorAll('.seg-row').forEach(row => {
    const key = row.dataset.config;
    row.querySelectorAll('.seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        sfx.click();
        row.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const val = btn.dataset.val;
        lobbyConfig[key] = (key === 'income' || key === 'lives') ? Number(val) : val;
        updateHomeSummary();
      });
    });
  });

  const wireSwitch = (id, key) => {
    const btn = $(id);
    btn.addEventListener('click', () => {
      sfx.click();
      lobbyConfig[key] = !lobbyConfig[key];
      btn.classList.toggle('on', lobbyConfig[key]);
      btn.textContent = lobbyConfig[key] ? '开启' : '关闭';
      updateHomeSummary();
    });
  };
  wireSwitch('toggle-altar', 'megaAltar');
  wireSwitch('toggle-hunt', 'hunt');

  $('btn-open-rules').addEventListener('click', () => { sfx.click(); $('modal-rules').classList.remove('hidden'); });
  $('btn-rules-confirm').addEventListener('click', () => { sfx.click(); $('modal-rules').classList.add('hidden'); });
  $('btn-open-seats-modal').addEventListener('click', () => { sfx.click(); $('modal-seats').classList.remove('hidden'); });
  $('btn-open-type-guide').addEventListener('click', () => { sfx.click(); $('modal-types').classList.remove('hidden'); });
  $('btn-open-codex').addEventListener('click', () => { sfx.click(); renderCodexModal(); $('modal-codex').classList.remove('hidden'); });
  $('btn-lobby-mute').addEventListener('click', toggleMute);
  $('btn-start-game').addEventListener('click', () => { sfx.click(); startMatch(); });

  document.querySelectorAll('.sheet-close').forEach(btn => {
    btn.addEventListener('click', () => {
      sfx.click();
      const targetId = btn.dataset.close;
      if (targetId.startsWith('drawer-')) closeAllSheets();
      else $(targetId).classList.add('hidden');
    });
  });

  ['modal-rules', 'modal-seats', 'modal-types', 'modal-codex'].forEach(mid => {
    $(mid).addEventListener('click', e => {
      if (e.target.id === mid) {
        sfx.click();
        $(mid).classList.add('hidden');
      }
    });
  });

  updateHomeSummary();
}

function toggleMute() {
  sfx.muted = !sfx.muted;
  $('btn-lobby-mute').textContent = sfx.muted ? '🔇' : '🔊';
  $('btn-mute').textContent = sfx.muted ? '🔇 音效：已静音' : '🔊 音效：已开启';
}

// ==================== 2. MATCH LIFECYCLE ====================

function startMatch() {
  $('lobby-screen').classList.remove('active');
  $('game-screen').classList.add('active');
  $('modal-gameover').classList.add('hidden');
  closeAllSheets();
  hideWildPopup();
  $('minimap-panel').classList.remove('open');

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
    window.addEventListener('resize', () => renderer && renderer.resize(viewState.camMode));
    wireGameControls();
  } else {
    renderer.resetCameraView();
  }
  requestAnimationFrame(() => {
    if (renderer) {
      renderer.resize(viewState.camMode);
      updateZoomIndicator();
    }
  });

  $('btn-open-altar').style.opacity = sim.config.megaAltar ? '1' : '0.4';
  $('btn-open-altar').disabled = !sim.config.megaAltar;
  $('btn-speed').textContent = `${sim.speedMult}X`;

  syncAllHud();

  if (rafId) cancelAnimationFrame(rafId);
  lastTs = performance.now();
  rafId = requestAnimationFrame(gameLoop);
}

function gameLoop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (sim && renderer) {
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

  if (viewState.selectedWildId && viewState.camMode === 'lane' && viewState.viewLaneIdx === 0) {
    const w = sim.human.wilds.find(x => x.uid === viewState.selectedWildId);
    if (!w) hideWildPopup();
    else positionWildPopup(w);
  }
}

function updateZoomIndicator() {
  const btn = $('btn-zoom-reset');
  if (btn && renderer) {
    btn.textContent = `${renderer.camZoom.toFixed(1)}×`;
  }
}

// ==================== 3. HUD SYNCHRONIZATION ====================

function syncAllHud() {
  if (!sim) return;
  const h = sim.human;

  $('hud-wave-num').textContent = `第${sim.wave}波`;
  const pd = $('hud-phase-dot');
  pd.textContent = sim.phase === 'battle' ? '交战' : '备战';
  pd.className = `wc-phase ${sim.phase === 'battle' ? 'battle' : 'prep'}`;
  $('btn-skip-prep').style.display = sim.phase === 'prep' ? '' : 'none';

  $('res-lives').textContent = h.lives;
  $('res-gold').textContent = h.gold.toLocaleString();
  $('res-berry').textContent = h.berry.toLocaleString();
  $('res-legend').textContent = h.hasLegendary ? '1/1' : '0/1';

  const aliveRank = 1 + sim.players.filter(p => !p.dead && p.lives > h.lives).length;
  const aliveCount = sim.players.filter(p => !p.dead).length;
  $('chip-rank-text').textContent = `排名 #${aliveRank}/${aliveCount} · 10人榜`;
  const activeArmy = sim.phase === 'battle' ? h.clones.length : h.owned.length;
  $('chip-army-text').textContent = `我军 ${activeArmy} · 野生 ${h.wilds.length}`;

  const f0 = h.finders[0] === 'random' ? '随机' : ELEMENTS[h.finders[0]].zh;
  const f1 = h.finders[1] === 'random' ? '随机' : ELEMENTS[h.finders[1]].zh;
  $('finder-btn-label').textContent = f0 === f1 ? `搜寻:${f0}` : `${f0}/${f1}`;

  let evoReady = 0;
  let altarReady = 0;
  for (const u of h.owned) {
    const d = UNITS[u.typeId];
    if (!d) continue;
    const nid = d.next?.[0];
    if (nid && UNITS[nid] && h.gold >= UNITS[nid].cost) evoReady++;
    if (d.isMaxNormal && sim.getMegaOfferForUnit(d.id)) altarReady++;
  }
  const evoBadge = $('army-evo-badge');
  evoBadge.textContent = String(evoReady);
  evoBadge.className = 'nav-badge gold';
  evoBadge.classList.toggle('hidden', evoReady === 0 || sim.phase === 'battle');

  const altarBadge = $('altar-ready-badge');
  if (altarBadge) {
    altarBadge.textContent = `🌟${altarReady}`;
    altarBadge.classList.toggle('hidden', altarReady === 0 || !sim.config.megaAltar);
  }

  // Plaza nav button lights up gently when Central Hexagram Boss is alive (NO Egg spoiler!)
  const bossAlive = Boolean(sim.plazaBoss && sim.plazaBoss.alive);
  const plazaBtn = $('btn-goto-plaza');
  if (plazaBtn) {
    plazaBtn.classList.toggle('boss-live', bossAlive);
    $('plaza-nav-label').textContent = viewState.camMode === 'plaza'
      ? '回我方'
      : (bossAlive ? '广场·霸主!' : '中央广场');
  }

  // Floating "一键全抓" button during Prep on human lane
  const catchAllBtn = $('btn-catch-all');
  if (catchAllBtn) {
    const onHomeLane = viewState.camMode === 'lane' && viewState.viewLaneIdx === 0;
    const summary = onHomeLane && sim.phase === 'prep' ? sim.getCatchAllSummary() : { count: 0, totalCost: 0 };
    if (summary.count > 0) {
      catchAllBtn.textContent = `⚡ 全抓${summary.count}只 (${summary.totalCost}G)`;
      catchAllBtn.classList.remove('hidden');
    } else {
      catchAllBtn.classList.add('hidden');
    }
  }

  const leftIdx = sim.getLeftNeighborIdx(0);
  const rightIdx = sim.getRightNeighborIdx(0);
  $('btn-cam-home').classList.toggle('active', viewState.camMode === 'lane' && viewState.viewLaneIdx === 0);
  $('btn-cam-left').classList.toggle('active', viewState.camMode === 'lane' && viewState.viewLaneIdx === leftIdx);
  $('btn-cam-right').classList.toggle('active', viewState.camMode === 'lane' && viewState.viewLaneIdx === rightIdx);
  $('btn-cam-plaza').classList.toggle('active', viewState.camMode === 'plaza');

  const spectating = viewState.camMode === 'plaza' || viewState.viewLaneIdx !== 0;
  $('spectate-banner').classList.toggle('hidden', !spectating);
  const raidBtn = $('btn-raid-plaza-boss');
  if (spectating) {
    if (viewState.camMode === 'plaza') {
      if (bossAlive) {
        const b = sim.plazaBoss;
        $('spectate-text').textContent = sim.plazaRaid.active
          ? `⚔ 讨伐中：${b.title} (${Math.round((b.hp / b.maxHp) * 100)}%)`
          : `☠ 遗迹霸主：${b.title} · 奖${b.goldReward}G`;
        raidBtn.classList.toggle('hidden', sim.plazaRaid.active);
      } else {
        $('spectate-text').textContent = '中央遗迹广场 · 7格超进祭坛 & 霸主魔窟';
        raidBtn.classList.add('hidden');
      }
    } else {
      const vp = sim.players[viewState.viewLaneIdx];
      const rel = vp.idx === leftIdx ? '(左邻攻我)' : (vp.idx === rightIdx ? '(右邻目标)' : '');
      $('spectate-text').textContent = `侦察 P${vp.idx + 1} ${vp.name} ${rel} · 兵力${vp.owned.length}`;
      raidBtn.classList.add('hidden');
    }
  } else {
    raidBtn.classList.add('hidden');
  }

  renderSelectedUnitBar();

  if (!$('drawer-army').classList.contains('hidden')) renderArmySheet();
  if (!$('drawer-altar').classList.contains('hidden')) renderAltarSheet();
  if (!$('drawer-berry').classList.contains('hidden')) renderBerrySheet();
  if (!$('drawer-finder').classList.contains('hidden')) renderFinderSheet();
  if (!$('drawer-scoreboard').classList.contains('hidden')) renderScoreboardSheet();
}

function renderSelectedUnitBar() {
  const navView = $('bottom-nav-view');
  const unitView = $('unit-selected-view');

  if (!viewState.selectedOwnedId || viewState.camMode !== 'lane' || viewState.viewLaneIdx !== 0) {
    navView.classList.remove('hidden');
    unitView.classList.add('hidden');
    return;
  }
  const u = sim.human.owned.find(o => o.uid === viewState.selectedOwnedId);
  if (!u) {
    viewState.selectedOwnedId = null;
    navView.classList.remove('hidden');
    unitView.classList.add('hidden');
    return;
  }

  navView.classList.add('hidden');
  unitView.classList.remove('hidden');

  const def = UNITS[u.typeId];
  const rInfo = ROW_INFO[def.row] || ROW_INFO.mid;
  $('sel-portrait').src = getSpriteUrlForUnit(def);
  $('sel-name').textContent = `${def.isMega ? '🌟' : (def.legendary ? '★' : '')}${def.name} Lv.${def.lvl}`;
  $('sel-types').innerHTML = `${makeElBadge(def.atk)}${makePassiveBadge(def)}`;
  const pHint = def.passiveTier >= 1
    ? `${def.passiveIcon}${def.passiveName}:${def.passiveShort}`
    : `升2阶觉醒【${def.passiveName}】`;
  $('sel-stats').textContent = `${rInfo.icon}${rInfo.short} · ${pHint}`;

  const actCol = $('sel-actions');
  actCol.innerHTML = '';

  if (def.isMega) {
    const doneTag = document.createElement('span');
    doneTag.className = 'mega-done-pill';
    doneTag.textContent = '🌟 MEGA终极形态';
    actCol.appendChild(doneTag);
  } else if (def.isMaxNormal && def.megaId) {
    // STRICT PC RULE: Must BOTH be Lv.100 MAX AND currently refreshed on THIS WAVE's 7-Pedestal MEGA Altar!
    const activeOffer = sim.getMegaOfferForUnit(def.id);
    if (activeOffer) {
      const btnMega = document.createElement('button');
      btnMega.className = 'uact-btn mega';
      btnMega.disabled = sim.phase === 'battle';
      btnMega.textContent = '🌟 本波可超进(免费)';
      btnMega.addEventListener('click', () => sim.megaEvolveOwned(u.uid));
      actCol.appendChild(btnMega);
    } else {
      const btnWait = document.createElement('button');
      btnWait.className = 'uact-btn mega-locked';
      btnWait.textContent = '⏳ 等祭坛刷新超进';
      btnWait.addEventListener('click', () => sim.megaEvolveOwned(u.uid));
      actCol.appendChild(btnWait);
    }
  } else {
    for (const nid of def.next.slice(0, 2)) {
      const nd = UNITS[nid];
      if (!nd) continue;
      const btn = document.createElement('button');
      btn.className = 'uact-btn evo';
      btn.disabled = sim.human.gold < nd.cost || sim.phase === 'battle';
      btn.textContent = nd.isMaxNormal ? `升满Lv.100 (${nd.cost}G)` : `升Lv.${nd.lvl} (${nd.cost}G)`;
      btn.addEventListener('click', () => sim.evolveOwned(u.uid, nid));
      actCol.appendChild(btn);
    }
    if (def.next.length === 1) {
      const nd = UNITS[def.next[0]];
      if (nd && nd.next.length > 0) {
        const btnMax = document.createElement('button');
        btnMax.className = 'uact-btn evo';
        btnMax.disabled = sim.human.gold < nd.cost || sim.phase === 'battle';
        btnMax.textContent = '直冲满级';
        btnMax.addEventListener('click', () => sim.evolveOwnedMax(u.uid, false));
        actCol.appendChild(btnMax);
      }
    }
    // Highlight if this unit's Lv.100 form IS on this wave's 7-pedestal Altar!
    const familyOnAltar = sim.megaOffers.some(o => o.needId === def.familyMaxId);
    if (familyOnAltar) {
      const btnHot = document.createElement('button');
      btnHot.className = 'uact-btn mega-locked';
      btnHot.textContent = '🔥本波祭坛有它!升满超进';
      btnHot.addEventListener('click', () => sim.megaEvolveOwned(u.uid));
      actCol.appendChild(btnHot);
    }
  }

  const sellGold = Math.max(8, Math.floor(u.invested * 0.85));
  const btnSell = document.createElement('button');
  btnSell.className = 'uact-btn sell';
  btnSell.disabled = sim.phase === 'battle';
  btnSell.textContent = `卖+${sellGold}`;
  btnSell.addEventListener('click', () => {
    sim.sellOwned(u.uid, false);
    viewState.selectedOwnedId = null;
    syncAllHud();
  });
  actCol.appendChild(btnSell);
}

// ==================== 4. BOTTOM SHEETS ====================

const SHEET_IDS = ['drawer-army', 'drawer-altar', 'drawer-berry', 'drawer-finder', 'drawer-scoreboard', 'drawer-menu'];
const NAV_BTN_IDS = ['btn-open-army', 'btn-open-altar', 'btn-open-berry', 'btn-open-finder'];

function closeAllSheets() {
  SHEET_IDS.forEach(id => $(id).classList.add('hidden'));
  NAV_BTN_IDS.forEach(id => $(id).classList.remove('active'));
  $('sheet-backdrop').classList.add('hidden');
}

function openSheet(sheetId, navBtnId, renderFn) {
  const el = $(sheetId);
  const wasHidden = el.classList.contains('hidden');
  closeAllSheets();
  if (wasHidden) {
    hideWildPopup();
    el.classList.remove('hidden');
    $('sheet-backdrop').classList.remove('hidden');
    if (navBtnId) $(navBtnId).classList.add('active');
    if (renderFn) renderFn();
  }
}

function renderArmySheet() {
  const h = sim.human;
  const list = $('army-group-list');
  list.innerHTML = '';
  $('btn-army-reserve').textContent = `留息:${sim.goldReserve}`;

  const threats = sim.getThreatSummary();
  if (threats.length > 0) {
    const summary = threats.map(t => {
      const defEl = ELEMENTS[t.el] || ELEMENTS.normal;
      const idx = ELEMENT_CYCLE.indexOf(t.el);
      const counterEl = idx >= 0 ? ELEMENTS[ELEMENT_CYCLE[(idx + 6) % 7]] : null;
      return `${defEl.icon}${defEl.zh}×${t.count}${counterEl ? `(用${counterEl.zh})` : ''}`;
    }).join(' · ');
    $('army-threat-bar').textContent = `左邻主力：${summary} | 升满命中本波7格祭坛可超进`;
  } else {
    $('army-threat-bar').textContent = `出战 ${h.owned.length} 只 · 升2阶觉醒被动 · 升满命中本波祭坛可超进`;
  }

  if (h.owned.length === 0) {
    list.innerHTML = `<div style="padding:24px;text-align:center;color:#7c8fa8;font-size:12px;">暂无出战灵兽，点击右上角【⚡ 全抓】或点野生灵兽契约吧！</div>`;
    return;
  }

  const groups = new Map();
  for (const u of h.owned) {
    if (!groups.has(u.typeId)) groups.set(u.typeId, []);
    groups.get(u.typeId).push(u);
  }
  const sorted = [...groups.entries()].sort((a, b) => {
    const da = UNITS[a[0]], db = UNITS[b[0]];
    const altarReadyA = da.isMaxNormal && sim.getMegaOfferForUnit(da.id) ? 3 : (sim.megaOffers.some(o => o.needId === da.familyMaxId) ? 1 : 0);
    const altarReadyB = db.isMaxNormal && sim.getMegaOfferForUnit(db.id) ? 3 : (sim.megaOffers.some(o => o.needId === db.familyMaxId) ? 1 : 0);
    if (altarReadyA !== altarReadyB) return altarReadyB - altarReadyA;
    const evoA = da.next[0] && h.gold >= (UNITS[da.next[0]]?.cost || 999999) ? 1 : 0;
    const evoB = db.next[0] && h.gold >= (UNITS[db.next[0]]?.cost || 999999) ? 1 : 0;
    if (evoA !== evoB) return evoB - evoA;
    return ((db.isMega ? 50000 : 0) + (db.legendary ? 10000 : 0) + db.lvl * 10 + b[1].length)
      - ((da.isMega ? 50000 : 0) + (da.legendary ? 10000 : 0) + da.lvl * 10 + a[1].length);
  });

  for (const [typeId, arr] of sorted) {
    const def = UNITS[typeId];
    const rInfo = ROW_INFO[def.row] || ROW_INFO.mid;
    const nid = def.next[0];
    const nd = nid ? UNITS[nid] : null;
    const activeOffer = def.isMaxNormal ? sim.getMegaOfferForUnit(def.id) : null;
    const familyOnAltar = !def.isMega && sim.megaOffers.some(o => o.needId === def.familyMaxId);
    const canOne = Boolean(nd && h.gold >= nd.cost && sim.phase === 'prep');
    const canMega = Boolean(activeOffer && sim.phase === 'prep');

    const card = document.createElement('div');
    card.className = `army-card${def.isMega ? ' is-mega' : (canMega ? ' mega-ready' : (canOne ? ' can-evo' : ''))}`;

    let btnAreaHtml = '';
    if (def.isMega) {
      btnAreaHtml = `<span class="mega-done-pill">🌟 MEGA满破</span>`;
    } else if (def.isMaxNormal) {
      if (activeOffer) {
        btnAreaHtml = `
          <button class="mini-mega-btn btn-mega-one" ${canMega ? '' : 'disabled'}>🌟 免费超进!</button>
          <span class="muted-tag">→ ${activeOffer.megaName}</span>
        `;
      } else {
        btnAreaHtml = `
          <span class="mega-lock-tag">⏳ 本波祭坛未刷</span>
          <span class="muted-tag">Lv.100 满级待超进</span>
        `;
      }
    } else if (nd) {
      btnAreaHtml = `
        <div class="army-btn-row">
          <button class="mini-gold-btn btn-up-one" ${canOne ? '' : 'disabled'}>${nd.isMaxNormal ? '升满' : '升1只'} ${nd.cost}G</button>
          ${arr.length > 1 ? `<button class="mini-gold-btn btn-up-all" ${canOne ? '' : 'disabled'}>全升×${arr.length}</button>` : ''}
        </div>
        <div class="army-btn-row">
          ${nd.next.length > 0 ? `<button class="mini-steel-btn btn-up-max" ${canOne ? '' : 'disabled'}>直冲满级</button>` : ''}
          ${familyOnAltar ? '<span class="altar-hot-tag">🔥本波祭坛有它!</span>' : '<span class="mega-lock-tag">🔒 升满看祭坛</span>'}
        </div>
      `;
    }

    card.innerHTML = `
      <div class="trade-card-main">
        <div class="portrait-frame mini"><img src="${getSpriteUrlForUnit(def)}" alt="" /></div>
        <div class="trade-card-left">
          <div class="trade-target">
            <span>${def.isMega ? '🌟' : (def.legendary ? '★' : '')}${def.name} Lv.${def.lvl}</span>
            ${arr.length > 1 ? `<span class="army-count-pill">×${arr.length}</span>` : ''}
            ${makeElBadge(def.atk)}
          </div>
          <div class="trade-need">${makePassiveBadge(def)} · ${rInfo.icon}${rInfo.short} | HP ${def.hp.toLocaleString()} · DPS ${def.dps}</div>
        </div>
      </div>
      <div class="army-card-btns">${btnAreaHtml}</div>
    `;
    const bOne = card.querySelector('.btn-up-one');
    if (bOne) bOne.addEventListener('click', () => sim.evolveOwned(arr[0].uid, nid));
    const bAll = card.querySelector('.btn-up-all');
    if (bAll) bAll.addEventListener('click', () => sim.evolveGroupByType(typeId, nid));
    const bMax = card.querySelector('.btn-up-max');
    if (bMax) bMax.addEventListener('click', () => sim.evolveOwnedMax(arr[0].uid, false));
    const bMega = card.querySelector('.btn-mega-one');
    if (bMega) bMega.addEventListener('click', () => sim.megaEvolveOwned(arr[0].uid));
    list.appendChild(card);
  }
}

// PC-Authentic 7-Pedestal Rotating MEGA Altar Drawer!
function renderAltarSheet() {
  const list = $('altar-slots-list');
  list.innerHTML = '';
  const amBtn = $('btn-auto-mega');
  amBtn.classList.toggle('on', sim.autoMega);
  amBtn.textContent = sim.autoMega ? '自动超进 开' : '自动超进 关';

  sim.megaOffers.forEach((offer, idx) => {
    const megaDef = UNITS[offer.megaId];
    const needDef = UNITS[offer.needId];
    if (!megaDef || !needDef) return;
    const match = sim.findMaxedMatchForAltar(sim.human, offer.needId);
    const ownsLower = !match && sim.human.owned.some(u => UNITS[u.typeId]?.family === needDef.family && !UNITS[u.typeId]?.isMega);
    const ready = Boolean(match) && sim.phase === 'prep';
    const card = document.createElement('div');
    card.className = `trade-card${match ? ' ready mega-ready' : ''}`;
    card.innerHTML = `
      <div class="trade-card-main">
        <div class="portrait-frame mini"><img src="${getSpriteUrlForUnit(megaDef)}" alt="" /></div>
        <div class="trade-card-left">
          <div class="trade-target">
            <span>#${idx + 1} ${megaDef.name}</span>
            ${makeElBadge(megaDef.atk)}
          </div>
          <div class="trade-need">需满级：<b>${offer.needName} (Lv.100)</b> ${ownsLower ? '<span class="altar-hot-tag">你有同族·快升满!</span>' : ''} · ${megaDef.passiveIcon}超·${megaDef.passiveName}</div>
        </div>
      </div>
      <button class="${ready ? 'mini-mega-btn' : 'trade-btn'}" ${ready ? '' : 'disabled'}>
        ${match ? (sim.phase === 'prep' ? '🌟 立即超进' : '备战期可超进') : (ownsLower ? '需先升满' : '未满级')}
      </button>
    `;
    const btn = card.querySelector('button');
    if (ready) btn.addEventListener('click', () => sim.executeMegaAltarSlot(idx));
    list.appendChild(card);
  });
}

function renderBerrySheet() {
  const h = sim.human;
  $('berry-harvester-count').textContent = `${h.harvesters} / 6`;
  const hireBtn = $('btn-hire-harvester');
  hireBtn.disabled = h.harvesters >= 6 || h.gold < 400;
  hireBtn.textContent = h.harvesters >= 6 ? '已满编' : '雇佣 (400G)';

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
      renderBerrySheet();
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
        <div class="tech-name" style="color:${elInfo.color}">${elInfo.icon} ${elInfo.zh}·${t.zh} (Lv.${curLvl}/${t.maxLvl})</div>
        <div class="tech-desc">${t.desc}</div>
      </div>
      <button class="mini-gold-btn" ${maxed || h.berry < cost ? 'disabled' : ''}>
        ${maxed ? '满级' : `${cost}灵果`}
      </button>
    `;
    const btn = card.querySelector('button');
    if (!maxed) btn.addEventListener('click', () => sim.upgradeBerryTech(activeBerryEl, t.key));
    list.appendChild(card);
  }
}

function renderFinderSheet() {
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
        renderFinderSheet();
      });
      grid.appendChild(btn);
    }
  }
}

function renderScoreboardSheet() {
  const list = $('scoreboard-list');
  list.innerHTML = '';
  const leftIdx = sim.getLeftNeighborIdx(0);
  const rightIdx = sim.getRightNeighborIdx(0);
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
      <span class="sb-lives">${p.dead ? 'DEAD' : `♥${p.lives}`}</span>
    `;
    row.addEventListener('click', () => {
      sfx.click();
      closeAllSheets();
      setCamera('lane', p.idx);
    });
    list.appendChild(row);
  }
}

// ==================== 5. WILD POPUP ====================

function showWildPopup(w) {
  viewState.selectedWildId = w.uid;
  viewState.selectedOwnedId = null;
  const def = UNITS[w.typeId];
  const megaDef = def.familyMegaId ? UNITS[def.familyMegaId] : null;
  const onAltarNow = sim.megaOffers.some(o => o.needId === def.familyMaxId);
  $('wp-portrait').src = getSpriteUrlForUnit(def);
  $('wp-name').textContent = `${def.legendary ? '★ ' : ''}${def.name}`;
  $('wp-types').innerHTML = `${makeElBadge(def.atk)}${def.def !== def.atk ? makeElBadge(def.def, '防') : ''}`;
  $('wp-role-row').innerHTML = `${makeRowBadge(def.row, def.roleTag)}${makePassiveBadge(def)}`;
  $('wp-stats').textContent = `HP ${def.hp} · DPS ${def.dps} · 射程${def.range} · 护甲${def.armor}`;
  $('wp-skill-box').innerHTML =
    `<b>${def.passiveIcon} 觉醒被动【${def.passiveName}】</b>${def.passiveDesc}`
    + (megaDef ? `<br><span style="color:#e9d5ff">🌟 升满Lv.100命中祭坛 → <b>${megaDef.name}</b>${onAltarNow ? ' (🔥本波已刷新!)' : ''}</span>` : '');

  const catchBtn = $('btn-catch-wild');
  const legendBlocked = def.legendary && sim.human.hasLegendary;
  catchBtn.disabled = legendBlocked || sim.human.gold < def.catchCost;
  catchBtn.textContent = legendBlocked ? '神印已满 (1/1)' : `契约 ${def.catchCost}G (${def.catchRate}%)`;

  $('wild-popup').classList.remove('hidden');
  positionWildPopup(w);
  syncAllHud();
}

function positionWildPopup(w) {
  const stage = $('battle-stage');
  const pop = $('wild-popup');
  const sw = stage.clientWidth;
  const sh = stage.clientHeight;
  const pt = renderer.worldToScreen(w.x, w.y);
  const pw = pop.offsetWidth || 276;
  const ph = pop.offsetHeight || 156;
  let left = pt.x - pw * 0.5;
  let top = pt.y - ph - 32;
  if (top < 42) top = pt.y + 32;
  left = Math.max(8, Math.min(sw - pw - 8, left));
  top = Math.max(38, Math.min(sh - ph - 8, top));
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function hideWildPopup() {
  viewState.selectedWildId = null;
  $('wild-popup').classList.add('hidden');
}

// ==================== 6. CAMERA, PINCH-TO-ZOOM, PAN & TOUCH CONTROLS ====================

function setCamera(camMode, laneIdx = 0) {
  viewState.camMode = camMode;
  if (camMode === 'lane') viewState.viewLaneIdx = laneIdx;
  hideWildPopup();
  if (camMode !== 'lane' || laneIdx !== 0) viewState.selectedOwnedId = null;
  if (renderer) {
    renderer.resetCameraView();
    renderer.resize(camMode);
    updateZoomIndicator();
  }
  syncAllHud();
}

function wireGameControls() {
  $('sheet-backdrop').addEventListener('click', () => { sfx.click(); closeAllSheets(); });

  $('btn-skip-prep').addEventListener('click', () => { sfx.click(); sim.skipPrep(); });
  $('btn-speed').addEventListener('click', () => {
    sfx.click();
    sim.speedMult = sim.speedMult === 1 ? 2 : (sim.speedMult === 2 ? 3 : 1);
    $('btn-speed').textContent = `${sim.speedMult}X`;
  });
  $('btn-top-menu').addEventListener('click', () => { sfx.click(); openSheet('drawer-menu', null); });

  $('btn-toggle-scoreboard').addEventListener('click', () => {
    sfx.click();
    openSheet('drawer-scoreboard', null, renderScoreboardSheet);
  });
  $('btn-catch-all').addEventListener('click', () => {
    hideWildPopup();
    sim.catchAllWilds();
  });
  $('btn-toggle-map').addEventListener('click', () => {
    sfx.click();
    $('minimap-panel').classList.toggle('open');
  });
  $('btn-close-map').addEventListener('click', () => {
    sfx.click();
    $('minimap-panel').classList.remove('open');
  });

  // One-handed Zoom Controls ("拉大看")
  $('btn-zoom-in').addEventListener('click', () => {
    sfx.click();
    renderer.setZoom(renderer.camZoom + 0.35);
    updateZoomIndicator();
  });
  $('btn-zoom-out').addEventListener('click', () => {
    sfx.click();
    renderer.setZoom(renderer.camZoom - 0.35);
    updateZoomIndicator();
  });
  $('btn-zoom-reset').addEventListener('click', () => {
    sfx.click();
    renderer.resetCameraView();
    updateZoomIndicator();
  });

  $('btn-cam-home').addEventListener('click', () => { sfx.click(); setCamera('lane', 0); $('minimap-panel').classList.remove('open'); });
  $('btn-cam-left').addEventListener('click', () => { sfx.click(); setCamera('lane', sim.getLeftNeighborIdx(0)); $('minimap-panel').classList.remove('open'); });
  $('btn-cam-right').addEventListener('click', () => { sfx.click(); setCamera('lane', sim.getRightNeighborIdx(0)); $('minimap-panel').classList.remove('open'); });
  $('btn-cam-plaza').addEventListener('click', () => { sfx.click(); setCamera('plaza'); $('minimap-panel').classList.remove('open'); });
  $('btn-return-home').addEventListener('click', () => { sfx.click(); setCamera('lane', 0); });
  $('btn-raid-plaza-boss').addEventListener('click', () => { sim.startPlazaBossRaid(); });

  $('minimap-canvas').addEventListener('pointerdown', e => {
    const rect = e.target.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * e.target.width;
    const my = ((e.clientY - rect.top) / rect.height) * e.target.height;
    const target = renderer.minimapClickToTarget(mx, my);
    sfx.click();
    setCamera(target.camMode, target.viewLaneIdx || 0);
    $('minimap-panel').classList.remove('open');
  });

  $('btn-open-army').addEventListener('click', () => { sfx.click(); openSheet('drawer-army', 'btn-open-army', renderArmySheet); });
  $('btn-open-finder').addEventListener('click', () => { sfx.click(); openSheet('drawer-finder', 'btn-open-finder', renderFinderSheet); });
  $('btn-open-berry').addEventListener('click', () => { sfx.click(); openSheet('drawer-berry', 'btn-open-berry', renderBerrySheet); });
  $('btn-open-altar').addEventListener('click', () => { sfx.click(); openSheet('drawer-altar', 'btn-open-altar', renderAltarSheet); });

  // Button 5: Jump to Central Plaza (to view 7 MEGA Pedestals, raid Central Boss, or start scouting manually!)
  $('btn-goto-plaza').addEventListener('click', () => {
    sfx.click();
    closeAllSheets();
    if (viewState.camMode === 'plaza') setCamera('lane', 0);
    else setCamera('plaza');
  });

  $('btn-deselect-unit').addEventListener('click', () => {
    sfx.click();
    viewState.selectedOwnedId = null;
    syncAllHud();
  });

  $('btn-army-weakest').addEventListener('click', () => sim.evolveAllAffordable('weakest'));
  $('btn-army-carry').addEventListener('click', () => sim.evolveAllAffordable('carry'));
  $('btn-army-arrange').addEventListener('click', () => { sim.autoArrangeFormation(); closeAllSheets(); });
  $('btn-army-reserve').addEventListener('click', () => {
    sfx.click();
    const steps = [0, 1000, 2000, 3000, 5000];
    sim.goldReserve = steps[(steps.indexOf(sim.goldReserve) + 1) % steps.length];
    renderArmySheet();
  });

  $('btn-auto-mega').addEventListener('click', () => {
    sfx.click();
    sim.autoMega = !sim.autoMega;
    renderAltarSheet();
  });
  $('btn-hire-harvester').addEventListener('click', () => sim.hireHarvester());

  $('btn-menu-codex').addEventListener('click', () => { sfx.click(); closeAllSheets(); renderCodexModal(); $('modal-codex').classList.remove('hidden'); });
  $('btn-menu-types').addEventListener('click', () => { sfx.click(); closeAllSheets(); $('modal-types').classList.remove('hidden'); });
  $('btn-menu-arrange').addEventListener('click', () => { closeAllSheets(); sim.autoArrangeFormation(); });
  $('btn-mute').addEventListener('click', () => { toggleMute(); });
  $('btn-back-lobby').addEventListener('click', () => {
    sfx.click();
    closeAllSheets();
    if (rafId) cancelAnimationFrame(rafId);
    $('game-screen').classList.remove('active');
    $('lobby-screen').classList.add('active');
  });

  $('btn-close-wild').addEventListener('click', () => { sfx.click(); hideWildPopup(); });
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

  $('btn-go-remake').addEventListener('click', () => { sfx.click(); startMatch(); });
  $('btn-go-lobby').addEventListener('click', () => {
    sfx.click();
    $('modal-gameover').classList.add('hidden');
    $('game-screen').classList.remove('active');
    $('lobby-screen').classList.add('active');
  });

  // === MULTI-TOUCH PINCH-TO-ZOOM + PAN + WHEEL ZOOM + CANVAS TAPS ===
  const canvas = $('game-canvas');
  const activePointers = new Map();
  let pinchState = null;
  let panPointerId = null;
  let panLastX = 0;
  let panLastY = 0;
  let panDistMoved = 0;

  canvas.addEventListener('wheel', e => {
    if (!sim || !renderer) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    renderer.setZoom(renderer.camZoom * factor, e.clientX, e.clientY);
    updateZoomIndicator();
  }, { passive: false });

  canvas.addEventListener('pointerdown', e => {
    if (!sim || !renderer) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // If 2 fingers are down -> start smooth Pinch-to-Zoom!
    if (activePointers.size === 2) {
      viewState.draggingUid = null;
      panPointerId = null;
      const pts = [...activePointers.values()];
      pinchState = {
        startDist: Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
        startZoom: renderer.camZoom,
        lastMidX: (pts[0].x + pts[1].x) * 0.5,
        lastMidY: (pts[0].y + pts[1].y) * 0.5,
      };
      return;
    }

    const pt = renderer.screenToWorld(e.clientX, e.clientY);

    // 1. Hidden Mystic Egg tap (works in Plaza AND in ANY of the 10 lanes when you spot it yourself!)
    if (sim.mysticEgg && sim.mysticEgg.active) {
      const inZone = (viewState.camMode === 'plaza' && sim.mysticEgg.zone === 'plaza') ||
                     (viewState.camMode === 'lane' && sim.mysticEgg.zone === `lane_${viewState.viewLaneIdx}`);
      if (inZone && Math.hypot(pt.x - sim.mysticEgg.x, pt.y - sim.mysticEgg.y) <= 38) {
        sim.claimMysticEggByHuman();
        return;
      }
    }

    // 2. Central Plaza Interactions (Click 7 MEGA Pedestals OR Click Central Hexagram Boss!)
    if (viewState.camMode === 'plaza') {
      // Check 7 MEGA Pedestals
      if (sim.config.megaAltar && sim.megaOffers.length === 7) {
        for (let i = 0; i < 7; i++) {
          const ped = PLAZA_PEDESTALS[i];
          if (Math.hypot(pt.x - ped.x, pt.y - (ped.y - 6)) <= 48) {
            sim.executeMegaAltarSlot(i);
            return;
          }
        }
      }
      // Check Central Hexagram Boss tap -> launch Raid!
      if (sim.plazaBoss && sim.plazaBoss.alive && !sim.plazaRaid.active) {
        if (Math.hypot(pt.x - sim.plazaBoss.x, pt.y - sim.plazaBoss.y) <= 95 || Math.hypot(pt.x - PLAZA_HEX_CENTER.x, pt.y - (PLAZA_HEX_CENTER.y + 92)) <= 65) {
          sim.startPlazaBossRaid();
          return;
        }
      }
      // Otherwise allow 1-finger panning across Central Plaza!
      panPointerId = e.pointerId;
      panLastX = e.clientX;
      panLastY = e.clientY;
      panDistMoved = 0;
      return;
    }

    // If spectating another player's lane (P2..P10), allow panning to inspect / hunt for the Egg!
    if (viewState.viewLaneIdx !== 0) {
      panPointerId = e.pointerId;
      panLastX = e.clientX;
      panLastY = e.clientY;
      panDistMoved = 0;
      return;
    }

    // 3. Finder Totems tap
    for (let i = 0; i < 2; i++) {
      const t = ZONES.totems[i];
      if (Math.hypot(pt.x - t.x, pt.y - t.y) <= 36) {
        sfx.click();
        openSheet('drawer-finder', 'btn-open-finder', renderFinderSheet);
        return;
      }
    }

    // 4. Wild Creature tap (Upper Pen — jumps on tap, double-tap to quick-catch!)
    let bestWild = null;
    let bestWDist = 42;
    for (const w of sim.human.wilds) {
      const d = Math.hypot(pt.x - w.x, pt.y - w.y);
      if (d < bestWDist) { bestWDist = d; bestWild = w; }
    }
    if (bestWild) {
      sim.pokeWild(bestWild.uid);
      const now = performance.now();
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

    // 5. Owned Creature tap / double-tap evolve (or MEGA if Lv.100 & on Altar!) / drag formation
    if (sim.phase === 'prep') {
      let bestOwned = null;
      let bestODist = 44;
      for (const u of sim.human.owned) {
        const d = Math.hypot(pt.x - u.x, pt.y - u.y);
        if (d < bestODist) { bestODist = d; bestOwned = u; }
      }
      if (bestOwned) {
        const now = performance.now();
        if (viewState.lastTapOwnedId === bestOwned.uid && now - viewState.lastTapOwnedTime < 360) {
          viewState.lastTapOwnedId = null;
          const bDef = UNITS[bestOwned.typeId];
          if (bDef?.next?.[0]) {
            sim.evolveOwned(bestOwned.uid, bDef.next[0]);
          } else if (bDef?.isMaxNormal) {
            sim.megaEvolveOwned(bestOwned.uid);
          }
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

    // Empty ground -> start camera pan (allows panning into forest/edges when zoomed or on portrait!)
    panPointerId = e.pointerId;
    panLastX = e.clientX;
    panLastY = e.clientY;
    panDistMoved = 0;
  });

  canvas.addEventListener('pointermove', e => {
    if (!sim || !renderer) return;
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Active 2-finger pinch-to-zoom + midpoint pan
    if (activePointers.size === 2 && pinchState) {
      const pts = [...activePointers.values()];
      const curDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;
      renderer.panByScreenDelta(midX - pinchState.lastMidX, midY - pinchState.lastMidY);
      renderer.setZoom(pinchState.startZoom * (curDist / pinchState.startDist), midX, midY);
      pinchState.lastMidX = midX;
      pinchState.lastMidY = midY;
      updateZoomIndicator();
      return;
    }

    // Dragging an owned unit in Prep
    if (viewState.draggingUid && sim.phase === 'prep') {
      const u = sim.human.owned.find(o => o.uid === viewState.draggingUid);
      if (!u) return;
      const pt = renderer.screenToWorld(e.clientX, e.clientY);
      u.x = Math.max(ZONES.battleLeft + 26, Math.min(ZONES.battleRight - 26, pt.x));
      u.y = Math.max(ZONES.battleTop + 18, Math.min(ZONES.battleBottom - 16, pt.y));
      viewState.dragMoved = true;
      return;
    }

    // Panning the viewport smoothly
    if (panPointerId === e.pointerId) {
      const dx = e.clientX - panLastX;
      const dy = e.clientY - panLastY;
      panLastX = e.clientX;
      panLastY = e.clientY;
      panDistMoved += Math.hypot(dx, dy);
      renderer.panByScreenDelta(dx, dy);
    }
  });

  const endPointer = e => {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) pinchState = null;
    if (panPointerId === e.pointerId) {
      if (panDistMoved < 8) {
        hideWildPopup();
        viewState.selectedOwnedId = null;
        syncAllHud();
      }
      panPointerId = null;
    }
    viewState.draggingUid = null;
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
}

// ==================== 7. BANNERS & GAME OVER ====================

function showBroadcast(msg) {
  const el = $('broadcast-banner');
  el.textContent = msg;
  el.classList.remove('hidden');
  if (broadcastTimeout) clearTimeout(broadcastTimeout);
  broadcastTimeout = setTimeout(() => el.classList.add('hidden'), 4200);
}

function showGameOver(won, rank) {
  $('go-title').textContent = won ? '🏆 荣耀夺冠 · 暗渊主宰！' : `☠ 防线陷落 · 第 ${rank} 名`;
  $('go-desc').textContent = won
    ? `你在【${MODE_LABELS[sim.config.mode]}】中击败了全部对手，坚守至第 ${sim.wave} 波！`
    : `你在第 ${sim.wave} 波防线崩溃，合理升满 Lv.100 把握 7 格祭坛超进并讨伐广场霸主再战！`;
  $('go-stats').innerHTML = `
    <div class="go-stat-box"><div class="go-stat-val">第 ${sim.wave} 波</div><div class="go-stat-lbl">坚持波次</div></div>
    <div class="go-stat-box"><div class="go-stat-val">${sim.totalCaught} 只 / ${sim.totalMegas} 超进</div><div class="go-stat-lbl">契约 / MEGA</div></div>
    <div class="go-stat-box"><div class="go-stat-val">${sim.bossesSlain} 霸主 / ${sim.eggsFound} 蛋</div><div class="go-stat-lbl">讨伐 / 寻蛋</div></div>
  `;
  $('modal-gameover').classList.remove('hidden');
}

initLobby();
