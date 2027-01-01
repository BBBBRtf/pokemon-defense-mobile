import {
  ELEMENTS,
  ELEMENT_CYCLE,
  ROW_INFO,
  CODEX_FAMILIES,
  UNITS,
} from './data/creatures.js';
import {
  GameRenderer,
  ZONES,
  PLAYER_BIOMES,
  LANE_RECTS,
  PLAZA_PEDESTALS_WORLD,
  PLAZA_HEX_WORLD,
  PLAYER_COLORS,
  zoneLocalToWorld,
} from './engine/renderer.js';
import { worldPointToZone } from './engine/world_layout.js';
import { GameSimulation } from './engine/simulation.js';
import { assets, getSpriteUrlForUnit } from './engine/assets.js';
import { sfx } from './engine/audio.js';

// Preload all 10 distinct dark-fantasy biome scenes, Central Plaza & 60 original 3D sprites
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

const AI_RIVAL_NAMES = [
  '熔岩领主', '暗影猎手', '雷霆领主', '霜寒领主', '炎魔战神',
  '虚空行者', '苍龙骑士', '深渊术士', '苍翠贤者', '血刃统帅',
];

const MODE_LABELS = {
  survival: '无尽慢守',
  duel: '经典慢打',
  fast_duel: '轻快决斗',
};

const PACE_LABELS = {
  slow: '超慢悠闲',
  average: '慢热标准',
  fast: '轻快节奏',
  super_fast: '紧凑节奏',
};

const MODE_SUMMARIES = {
  duel:      '经典慢打 · 初始350金 · 慢热战斗与发育 · 第10波起霸主渐进降临 · 5%利息',
  fast_duel: '轻快决斗 · 初始460金 · 10大独立地貌 · 第10波起霸主渐进降临 · 3%利息',
  survival:  '无尽慢守 · 初始400金 · 18野生 · 第10波起霸主渐进强袭 · 8%高额利息',
};

const ELEMENT_SVGS = {
  random:    `<svg class="el-svg" viewBox="0 0 18 18" aria-hidden="true"><polygon points="9,1.8 11.4,6.6 16.5,7.3 12.7,11 13.7,16.1 9,13.6 4.3,16.1 5.3,11 1.5,7.3 6.6,6.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="9" cy="9.2" r="2" fill="currentColor"/></svg>`,
  normal:    `<svg class="el-svg" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 2.5L15 7v5.5L9 15.8 3 12.5V7l6-4.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="9" cy="9.2" r="2.2" fill="currentColor"/></svg>`,
  lightning: `<svg class="el-svg" viewBox="0 0 18 18" aria-hidden="true"><polygon points="10.4,1.8 4.2,10 8.6,10 7.4,16.2 13.8,7.8 9.4,7.8" fill="currentColor"/></svg>`,
  water:     `<svg class="el-svg" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 2C6.5 6 4.4 8.6 4.4 11.4a4.6 4.6 0 009.2 0C13.6 8.6 11.5 6 9 2z" fill="currentColor"/></svg>`,
  fire:      `<svg class="el-svg" viewBox="0 0 18 18" aria-hidden="true"><path d="M9.6 1.8c.5 2.7-1.2 4.3-2.2 5.6-1.2 1.5-2.6 2.8-2.6 5A4.6 4.6 0 009.4 17a4.6 4.6 0 004.6-4.7c0-3.2-2.2-5.7-4.4-10.5z" fill="currentColor"/></svg>`,
  grass:     `<svg class="el-svg" viewBox="0 0 18 18" aria-hidden="true"><path d="M14.8 3.2C8.8 3.2 4.2 6.8 3.6 13.2c5.4.6 10.6-2.4 11.2-10z" fill="currentColor"/><path d="M3.6 14.8L10.4 8" stroke="#0d1216" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  psychic:   `<svg class="el-svg" viewBox="0 0 18 18" aria-hidden="true"><path d="M1.8 9c1.8-3.2 4.4-4.8 7.2-4.8s5.4 1.6 7.2 4.8c-1.8 3.2-4.4 4.8-7.2 4.8S3.6 12.2 1.8 9z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="9" cy="9" r="2.6" fill="currentColor"/></svg>`,
  fighter:   `<svg class="el-svg" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 2.2L15 4.8v4.6c0 3.4-2.5 5.6-6 6.8-3.5-1.2-6-3.4-6-6.8V4.8L9 2.2z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 5.2v7.6M6 8.5h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  dragon:    `<svg class="el-svg" viewBox="0 0 18 18" aria-hidden="true"><polygon points="9,1.8 14.8,6.2 12.8,15.5 5.2,15.5 3.2,6.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><polygon points="9,5 11.5,9.5 9,13 6.5,9.5" fill="currentColor"/></svg>`,
};

const SOUND_ON_SVG = `<svg class="ui-svg-sm" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 7.5h3.2L11 4v12l-4.3-3.5H3.5z" fill="currentColor"/><path d="M13.8 7.2a4 4 0 010 5.6M15.8 5.2a6.8 6.8 0 010 9.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const SOUND_OFF_SVG = `<svg class="ui-svg-sm" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 7.5h3.2L11 4v12l-4.3-3.5H3.5z" fill="currentColor"/><path d="M13.5 7.5l4 5M17.5 7.5l-4 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;

const lobbyConfig = {
  mode: 'duel',
  income: 90,
  lives: 50,
  pace: 'average',
  megaAltar: true,
  hunt: true,
  seat: 0, // 0..9 or 'random'
};

let sim = null;
let renderer = null;
let rafId = null;
let lastTs = 0;
let broadcastTimeout = null;
let activeCodexFilter = 'all';

const viewState = {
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

  const isRandom = lobbyConfig.seat === 'random';
  const badgeEl = $('home-seat-badge');
  const subEl = $('home-seat-sub');
  const thumbEl = $('home-area-thumb');
  const titleEl = $('home-area-title');
  const areaSubEl = $('home-area-sub');

  if (isRandom) {
    if (badgeEl) {
      badgeEl.textContent = '🎲';
      badgeEl.style.background = 'linear-gradient(135deg, #9333ea, #d97706)';
    }
    if (subEl) subEl.textContent = '随机秘境区域 · 点此切换';
    if (thumbEl) {
      thumbEl.style.backgroundImage = 'linear-gradient(135deg, #7e22ce, #c2410c)';
      thumbEl.style.borderColor = '#e879f9';
      thumbEl.textContent = '🎲';
    }
    if (titleEl) titleEl.textContent = '出生区域：随机秘境（P1–P10）';
    if (areaSubEl) areaSubEl.textContent = '开局随机分配 10 大独立地貌场景之一';
  } else {
    const idx = Math.max(0, Math.min(9, Number(lobbyConfig.seat) || 0));
    const biome = PLAYER_BIOMES[idx];
    const leftIdx = (idx + 9) % 10;
    const rightIdx = (idx + 1) % 10;
    if (badgeEl) {
      badgeEl.textContent = `P${idx + 1}`;
      badgeEl.style.background = PLAYER_COLORS[idx];
    }
    if (subEl) subEl.textContent = `出生区：${biome.name} · 点此选区`;
    if (thumbEl) {
      thumbEl.style.backgroundImage = `url('assets/bg/biomes/${biome.key}.jpg')`;
      thumbEl.style.borderColor = biome.accent;
      thumbEl.textContent = '';
    }
    if (titleEl) titleEl.textContent = `出生区域：P${idx + 1} ${biome.name}`;
    if (areaSubEl) {
      areaSubEl.textContent = lobbyConfig.mode === 'survival'
        ? `无尽生存 · 独守 P${idx + 1} ${biome.name} 秘境战场`
        : `防左邻 P${leftIdx + 1}(${PLAYER_BIOMES[leftIdx].name}) · 攻右邻 P${rightIdx + 1}(${PLAYER_BIOMES[rightIdx].name})`;
    }
  }
}

function renderSeatPicker() {
  const topRow = $('seats-top');
  const botRow = $('seats-bottom');
  if (!topRow || !botRow) return;
  topRow.innerHTML = '';
  botRow.innerHTML = '';

  const isRandom = lobbyConfig.seat === 'random';
  const curIdx = isRandom ? -1 : Math.max(0, Math.min(9, Number(lobbyConfig.seat) || 0));
  const leftIdx = isRandom ? -1 : (curIdx + 9) % 10;
  const rightIdx = isRandom ? -1 : (curIdx + 1) % 10;

  PLAYER_BIOMES.forEach((biome, i) => {
    const isMe = i === curIdx;
    const isLeft = !isRandom && i === leftIdx;
    const isRight = !isRandom && i === rightIdx;

    const card = document.createElement('button');
    card.type = 'button';
    card.setAttribute('role', 'radio');
    card.setAttribute('aria-checked', String(isMe));
    card.dataset.seat = String(i);
    card.className = `seat-card${isMe ? ' me' : ''}${isLeft ? ' neighbor-left' : ''}${isRight ? ' neighbor-right' : ''}`;

    let tagClass = '';
    let tagText = AI_RIVAL_NAMES[i];
    if (isMe) {
      tagClass = 'me';
      tagText = '★我方';
    } else if (isLeft && lobbyConfig.mode !== 'survival') {
      tagClass = 'left';
      tagText = '←攻我';
    } else if (isRight && lobbyConfig.mode !== 'survival') {
      tagClass = 'right';
      tagText = '我攻→';
    }

    card.innerHTML = `
      <img class="seat-bg" src="assets/bg/biomes/${biome.key}.jpg" alt="" />
      <span class="seat-scrim" aria-hidden="true"></span>
      <div class="seat-badge" style="background:${PLAYER_COLORS[i]}">P${i + 1}</div>
      <div class="seat-biome">${biome.name}</div>
      <div class="seat-tag ${tagClass}">${tagText}</div>
    `;
    card.addEventListener('click', () => {
      sfx.click();
      lobbyConfig.seat = i;
      renderSeatPicker();
      updateHomeSummary();
    });
    (i < 5 ? topRow : botRow).appendChild(card);
  });

  const sub = $('seats-modal-sub');
  if (sub) {
    if (isRandom) {
      sub.textContent = '已选【🎲 随机区域】· 点击任意秘境卡片可指定出生位置';
    } else {
      const meBiome = PLAYER_BIOMES[curIdx];
      const lBiome = PLAYER_BIOMES[leftIdx];
      const rBiome = PLAYER_BIOMES[rightIdx];
      sub.textContent = `已选 P${curIdx + 1}【${meBiome.name}】· 防左邻 P${leftIdx + 1}(${lBiome.name}) / 攻右邻 P${rightIdx + 1}(${rBiome.name})`;
    }
  }

  const randBtn = $('btn-seat-random');
  if (randBtn) {
    randBtn.classList.toggle('active', isRandom);
    randBtn.setAttribute('aria-pressed', String(isRandom));
  }
}

function makeElBadge(elKey, prefix = '') {
  const el = ELEMENTS[elKey] || ELEMENTS.normal;
  const ico = ELEMENT_SVGS[elKey] || ELEMENT_SVGS.normal;
  return `<span class="el-badge" style="background:${el.bg};color:${el.color}">${prefix}${ico}<span>${el.zh}</span></span>`;
}

function makeRowBadge(rowKey, roleTag = '') {
  const r = ROW_INFO[rowKey] || ROW_INFO.mid;
  return `<span class="row-pill" style="color:${r.color};border-color:${r.color}55;background:${r.color}18">${r.label}</span>`
    + (roleTag ? `<span class="role-tag-pill">${roleTag}</span>` : '');
}

function makePassiveBadge(def) {
  if (!def.passiveName) return '';
  if (def.passiveId === 'plain_troop') {
    return `<span class="passive-pill locked">常规战兵</span>`;
  }
  if (def.isMega) {
    return `<span class="passive-pill mega">★ 超·${def.passiveName}</span>`;
  }
  if (def.passiveTier >= 1) {
    return `<span class="passive-pill">✦ ${def.passiveName}${def.passiveTier >= 2 ? ' MAX' : ''}</span>`;
  }
  return `<span class="passive-pill locked">2阶解锁:${def.passiveName}</span>`;
}

function renderCodexModal() {
  const inActiveMatch = Boolean(sim && $('game-screen').classList.contains('active'));
  const isCoreForView = u => inActiveMatch
    ? sim.isFamilyMegaEligible(u.family)
    : Boolean(u.familyMegaId);

  const subEl = $('codex-modal-sub');
  if (subEl) {
    subEl.textContent = inActiveMatch
      ? '本局已随机抽取 8 只限定超进核心（每把随机换！）· 7座石台全满轮换，其余为兵种'
      : '每局开局随机从候选池抽取 8 只限定超进核心（局局不同！）· 7座石台全满轮换';
  }

  const tabs = $('codex-filter-tabs');
  tabs.innerHTML = '';
  const megaCount = CODEX_FAMILIES.filter(isCoreForView).length;
  const filters = [
    { key: 'all', html: `全部(${CODEX_FAMILIES.length})` },
    { key: 'mega', html: inActiveMatch ? `★本局超进(${megaCount})` : `★候选超进(${megaCount})` },
    { key: 'legend', html: '神兽/限定' },
    ...ELEMENT_CYCLE.map(k => ({ key: k, html: `<span style="color:${ELEMENTS[k].color}">${ELEMENT_SVGS[k]}</span>${ELEMENTS[k].zh}` })),
  ];
  for (const f of filters) {
    const b = document.createElement('button');
    b.className = `bel-tab${activeCodexFilter === f.key ? ' active' : ''}`;
    b.innerHTML = f.html;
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
    if (activeCodexFilter === 'mega') return isCoreForView(u);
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
    const eligibleNow = isCoreForView(u);
    const megaDef = (eligibleNow && u.familyMegaId) ? UNITS[u.familyMegaId] : null;
    if (megaDef) chain.push(`★${megaDef.name}(祭坛免费超进)`);

    const card = document.createElement('div');
    card.className = `codex-card${u.legendary || megaDef ? ' legend' : ''}`;
    card.innerHTML = `
      <div class="portrait-frame small"><img src="${getSpriteUrlForUnit(u)}" alt="" /></div>
      <div class="codex-info">
        <div class="codex-head">
          <span class="codex-name">${u.legendary ? '★' : (megaDef ? '✦' : '')}${u.name} (${u.catchCost}G)</span>
          ${makeElBadge(u.atk)}
          ${makeRowBadge(u.row, u.roleTag)}
        </div>
        <div class="codex-skill">${u.passiveId === 'plain_troop' ? `<b>常规战兵：</b>${u.passiveDesc}` : `<b>被动【${u.passiveName}】</b>${u.passiveDesc}`}</div>
        <div class="codex-chain">${megaDef
          ? `${inActiveMatch ? '本局限定超进' : '候选超进路线'}：${chain.join(' → ')}`
          : `兵种路线（${inActiveMatch ? '本局上限Lv.100' : '上限Lv.100'}）：${chain.join(' → ')}`}</div>
      </div>
    `;
    list.appendChild(card);
  }
}

function initLobby() {
  initTelegramMiniApp();
  renderSeatPicker();

  document.querySelectorAll('.mode-card').forEach(btn => {
    btn.addEventListener('click', () => {
      sfx.click();
      document.querySelectorAll('.mode-card').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      lobbyConfig.mode = btn.dataset.val;
      renderSeatPicker();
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

  const openAreaModal = () => {
    sfx.click();
    renderSeatPicker();
    $('modal-seats').classList.remove('hidden');
  };

  $('btn-open-rules').addEventListener('click', () => { sfx.click(); $('modal-rules').classList.remove('hidden'); });
  $('btn-rules-confirm').addEventListener('click', () => { sfx.click(); $('modal-rules').classList.add('hidden'); });
  $('btn-open-seats-modal').addEventListener('click', openAreaModal);
  $('btn-open-area-picker').addEventListener('click', openAreaModal);
  $('btn-seat-random').addEventListener('click', () => {
    sfx.click();
    lobbyConfig.seat = 'random';
    renderSeatPicker();
    updateHomeSummary();
  });
  $('btn-seats-confirm').addEventListener('click', () => {
    sfx.click();
    $('modal-seats').classList.add('hidden');
  });
  $('btn-open-type-guide').addEventListener('click', () => { sfx.click(); $('modal-types').classList.remove('hidden'); });
  $('btn-open-codex').addEventListener('click', () => { sfx.click(); renderCodexModal(); $('modal-codex').classList.remove('hidden'); });
  $('btn-lobby-mute').addEventListener('click', toggleMute);
  const lobbyFsBtn = $('btn-lobby-fullscreen');
  if (lobbyFsBtn) lobbyFsBtn.addEventListener('click', () => { sfx.click(); toggleFullscreen(); });
  $('btn-start-game').addEventListener('click', () => { sfx.click(); startMatch(); });

  // Prevent iOS Safari accidental browser pinch/double-tap page zoom & viewport drift
  const blockBrowserZoom = e => e.preventDefault();
  document.addEventListener('gesturestart', blockBrowserZoom, { passive: false });
  document.addEventListener('gesturechange', blockBrowserZoom, { passive: false });
  document.addEventListener('gestureend', blockBrowserZoom, { passive: false });
  document.addEventListener('dblclick', blockBrowserZoom, { passive: false });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('scroll', () => {
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
    });
  }

  document.addEventListener('fullscreenchange', syncFullscreenUi);
  document.addEventListener('webkitfullscreenchange', syncFullscreenUi);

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
  syncFullscreenUi();
}

function getNativeFullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function syncFullscreenUi() {
  const isNativeFs = Boolean(getNativeFullscreenElement());
  const gameScreen = $('game-screen');
  const isImmersive = Boolean(gameScreen && gameScreen.classList.contains('immersive-clean'));
  const active = isNativeFs || isImmersive;

  const lobbyFsLbl = $('lobby-fs-label');
  if (lobbyFsLbl) lobbyFsLbl.textContent = isNativeFs ? '退全屏' : '全屏';

  const fsBtn = $('btn-fullscreen');
  if (fsBtn) fsBtn.classList.toggle('active', active);

  const restoreBtn = $('btn-exit-immersive');
  if (restoreBtn) restoreBtn.classList.toggle('hidden', !isImmersive);

  const menuFsLbl = $('menu-fs-label');
  if (menuFsLbl) {
    menuFsLbl.textContent = active
      ? '退出全屏 / 恢复常规底部操作栏'
      : '全屏 / 沉浸极简视野（收起底栏看全屏）';
  }
}

function setImmersiveCleanMode(enable) {
  const gs = $('game-screen');
  if (!gs) return;
  gs.classList.toggle('immersive-clean', enable);
  syncFullscreenUi();
  if (renderer) {
    requestAnimationFrame(() => {
      renderer.resize();
      syncCameraUi();
    });
  }
}

async function toggleFullscreen() {
  const docEl = document.documentElement;
  const reqFs = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
  const exitFs = document.exitFullscreen || document.webkitExitFullscreen;
  const inBattle = $('game-screen')?.classList.contains('active');
  const isImmersive = $('game-screen')?.classList.contains('immersive-clean');

  if (getNativeFullscreenElement()) {
    if (isImmersive) setImmersiveCleanMode(false);
    try { await exitFs.call(document); } catch { /* ignore */ }
    syncFullscreenUi();
    return;
  }

  if (isImmersive) {
    setImmersiveCleanMode(false);
    return;
  }

  if (reqFs) {
    try {
      await reqFs.call(docEl, { navigationUI: 'hide' });
      syncFullscreenUi();
      return;
    } catch {
      // Fallback for iPhone Safari tabs where requestFullscreen is restricted by iOS
    }
  }

  if (inBattle) {
    setImmersiveCleanMode(true);
    showBroadcast('✦ 已开启沉浸全屏视野！（Safari 点地址栏「隐藏工具栏」或「添加到主屏幕」可隐藏浏览器顶栏）');
  } else {
    showBroadcast('✦ iPhone Safari 点分享 →「添加到主屏幕」或地址栏「隐藏工具栏」即可真全屏游玩！');
  }
}

function toggleMute() {
  sfx.muted = !sfx.muted;
  const lobbyMute = $('btn-lobby-mute');
  if (lobbyMute) lobbyMute.innerHTML = sfx.muted ? SOUND_OFF_SVG : SOUND_ON_SVG;
  const menuIco = $('menu-mute-ico');
  if (menuIco) menuIco.innerHTML = sfx.muted ? SOUND_OFF_SVG : SOUND_ON_SVG;
  const menuLbl = $('menu-mute-label');
  if (menuLbl) menuLbl.textContent = sfx.muted ? '音效：已静音' : '音效：已开启';
}

// ==================== 2. MATCH LIFECYCLE ====================

let _lastClockSec = -1;

function startMatch() {
  $('lobby-screen').classList.remove('active');
  $('game-screen').classList.add('active');
  $('modal-gameover').classList.add('hidden');
  closeAllSheets();
  hideWildPopup();
  $('minimap-panel').classList.remove('open', 'user-collapsed');
  _lastClockSec = -1;

  viewState.selectedWildId = null;
  viewState.selectedOwnedId = null;
  viewState.draggingUid = null;

  sim = new GameSimulation(lobbyConfig, {
    onBroadcast: showBroadcast,
    onHudDirty: (statsOnly = false) => syncAllHud(statsOnly),
    onPhaseChange: phase => {
      if (phase === 'battle') {
        hideWildPopup();
        viewState.draggingUid = null;
      }
      syncAllHud(false);
    },
    onShake: amt => { if (renderer) renderer.triggerShake(amt); },
    onGameOver: showGameOver,
  });

  if (!renderer) {
    renderer = new GameRenderer($('game-canvas'), $('minimap-canvas'));
    let resizeRaf = null;
    const handleViewportResize = () => {
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null;
        if (!renderer) return;
        renderer.resize();
        syncCameraUi();
      });
    };
    window.addEventListener('resize', handleViewportResize);
    window.addEventListener('orientationchange', () => {
      handleViewportResize();
      setTimeout(handleViewportResize, 160);
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportResize);
    }
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(handleViewportResize);
      ro.observe($('battle-stage'));
    }
    wireGameControls();
  }
  requestAnimationFrame(() => {
    if (renderer && sim) {
      renderer.resize();
      renderer.focusLane(sim.humanIdx, true);
      syncCameraUi();
    }
  });

  $('btn-open-altar').style.opacity = sim.config.megaAltar ? '1' : '0.4';
  $('btn-open-altar').disabled = !sim.config.megaAltar;
  $('btn-speed').textContent = `${sim.speedMult}X`;

  syncAllHud(false);
  syncFullscreenUi();

  if (rafId) cancelAnimationFrame(rafId);
  lastTs = performance.now();
  rafId = requestAnimationFrame(gameLoop);
}

let _camUiAccum = 0;
function gameLoop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (sim && renderer) {
    sim.update(dt);
    renderer.render(sim, viewState, dt);
    updateRealtimeClock();
    _camUiAccum += dt;
    if (_camUiAccum >= 0.16) {
      _camUiAccum = 0;
      syncCameraUi();
    }
  }
  rafId = requestAnimationFrame(gameLoop);
}

function updateRealtimeClock() {
  if (!sim || !renderer) return;
  const sec = Math.max(0, Math.ceil(sim.timer));
  if (sec !== _lastClockSec) {
    _lastClockSec = sec;
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    $('hud-timer').textContent = `${mm}:${ss}`;
  }

  if (viewState.selectedWildId) {
    if (renderer.isNearFullWorld() || !sim.human.wilds.some(x => x.uid === viewState.selectedWildId)) {
      hideWildPopup();
    }
  }
}

function syncCameraUi() {
  if (!sim || !renderer) return;
  const hIdx = sim.humanIdx;
  const isOverview = renderer.isNearFullWorld();
  const focus = renderer.getFocusedZone();
  const ratio = renderer.getZoomRatio();

  const zoomValBtn = $('btn-zoom-reset');
  if (zoomValBtn) {
    zoomValBtn.textContent = isOverview ? '全图' : `${ratio.toFixed(1)}×`;
  }
  const zoomWorldBtn = $('btn-zoom-world');
  if (zoomWorldBtn) {
    zoomWorldBtn.classList.toggle('active', isOverview);
    zoomWorldBtn.textContent = isOverview ? '我方' : '全图';
  }
  const ovNav = $('btn-world-overview');
  if (ovNav) {
    ovNav.classList.toggle('active', isOverview);
    $('overview-nav-label').textContent = isOverview ? '回我方' : '全图';
  }

  const bossActive = sim.wave >= sim.bossUnlockWave && Boolean(sim.plazaBoss);
  const plazaBtn = $('btn-goto-plaza');
  if (plazaBtn) {
    plazaBtn.classList.toggle('boss-live', bossActive);
    $('plaza-nav-label').textContent = focus.mode === 'plaza'
      ? '回我方'
      : (bossActive ? '霸主!' : '广场');
  }

  const leftIdx = sim.getLeftNeighborIdx(hIdx);
  $('btn-cam-home').classList.toggle('active', focus.mode === 'lane' && focus.laneIdx === hIdx);
  $('btn-cam-left').classList.toggle('active', focus.mode === 'lane' && focus.laneIdx === leftIdx);
  $('btn-cam-plaza').classList.toggle('active', focus.mode === 'plaza');
  $('btn-cam-world').classList.toggle('active', isOverview);

  const gameScreenEl = $('game-screen');
  if (gameScreenEl) gameScreenEl.classList.toggle('overview-mode', isOverview);

  const onHomeLane = focus.mode === 'lane' && focus.laneIdx === hIdx && !isOverview;
  const spectateBanner = $('spectate-banner');
  spectateBanner.classList.toggle('hidden', onHomeLane);
  if (!onHomeLane) {
    if (isOverview) {
      $('spectate-text').textContent = '✦ 全图总览 · 点赛道进入 / 双指缩放寻蛋';
    } else if (focus.mode === 'plaza') {
      $('spectate-text').textContent = bossActive
        ? `☠ 第${sim.wave}波【${sim.plazaBoss.title}】· 开波降临全图`
        : `中央广场 · 7座超进神坛 & 第${sim.bossUnlockWave}波魔窟`;
    } else {
      const vp = sim.players[focus.laneIdx] || sim.human;
      const rightIdx = sim.getRightNeighborIdx(hIdx);
      const rel = vp.idx === leftIdx ? '(左邻攻我)' : (vp.idx === rightIdx ? '(右邻目标)' : '');
      $('spectate-text').textContent = `侦察 P${vp.idx + 1} ${vp.name} · ${vp.biome.name} ${rel} · 兵力${vp.owned.length}`;
    }
  }
}

// ==================== 3. HUD SYNCHRONIZATION ====================

function syncAllHud(statsOnly = false) {
  if (!sim) return;
  const h = sim.human;

  $('hud-wave-num').textContent = `第${sim.wave}波`;
  const isBattle = sim.phase === 'battle';
  const pd = $('hud-phase-dot');
  pd.textContent = isBattle ? '交战' : '备战';
  pd.className = `wc-phase ${isBattle ? 'battle' : 'prep'}`;
  const wc = $('hud-wave-chip');
  if (wc) wc.className = `wave-chip ${isBattle ? 'battle' : 'prep'}`;
  $('btn-skip-prep').style.display = sim.phase === 'prep' ? '' : 'none';

  $('res-lives').textContent = h.lives;
  $('res-gold').textContent = h.gold.toLocaleString();
  $('res-legend').textContent = h.hasLegendary ? '1/1' : '0/1';

  const rankDot = $('chip-rank-dot');
  if (rankDot) rankDot.style.background = PLAYER_COLORS[sim.humanIdx];
  const aliveRank = 1 + sim.players.filter(p => !p.dead && p.lives > h.lives).length;
  $('chip-rank-text').textContent = `P${sim.humanIdx + 1} #${aliveRank}`;
  const activeArmy = isBattle ? h.clones.length : h.owned.length;
  const armyLbl = $('army-nav-label');
  if (armyLbl) armyLbl.textContent = activeArmy > 0 ? `军团(${activeArmy})` : '军团';
  const legacyArmyChip = $('chip-army-text');
  if (legacyArmyChip) legacyArmyChip.textContent = `我军 ${activeArmy} · 野生 ${h.wilds.length}`;

  // During periodic 0.45s battle ticks, skip rebuilding open drawers & unit buttons so clicks never drop and frames never hitch!
  if (statsOnly) {
    if (!$('drawer-scoreboard').classList.contains('hidden')) renderScoreboardSheet();
    return;
  }

  const f0 = h.finders[0] === 'random' ? '随机' : ELEMENTS[h.finders[0]].zh;
  const f1 = h.finders[1] === 'random' ? '随机' : ELEMENTS[h.finders[1]].zh;
  $('finder-btn-label').textContent = f0 === f1 ? `搜:${f0}` : `${f0}/${f1}`;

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
  evoBadge.classList.toggle('hidden', evoReady === 0 || isBattle);

  const altarBadge = $('altar-ready-badge');
  if (altarBadge) {
    altarBadge.textContent = `🌟${altarReady}`;
    altarBadge.classList.toggle('hidden', altarReady === 0 || !sim.config.megaAltar);
  }

  syncCameraUi();
  renderSelectedUnitBar();

  if (!$('drawer-army').classList.contains('hidden')) renderArmySheet();
  if (!$('drawer-altar').classList.contains('hidden')) renderAltarSheet();
  if (!$('drawer-finder').classList.contains('hidden')) renderFinderSheet();
  if (!$('drawer-scoreboard').classList.contains('hidden')) renderScoreboardSheet();
}

function renderSelectedUnitBar() {
  const navView = $('bottom-nav-view');
  const unitView = $('unit-selected-view');
  const gameScreen = $('game-screen');
  const bottomBar = document.querySelector('.battle-bottombar');

  if (!viewState.selectedOwnedId) {
    navView.classList.remove('unit-active-hide');
    unitView.classList.add('hidden');
    if (gameScreen) gameScreen.classList.remove('unit-selected-mode');
    if (bottomBar) bottomBar.classList.remove('has-active-unit');
    return;
  }
  const u = sim.human.owned.find(o => o.uid === viewState.selectedOwnedId);
  if (!u) {
    viewState.selectedOwnedId = null;
    navView.classList.remove('unit-active-hide');
    unitView.classList.add('hidden');
    if (gameScreen) gameScreen.classList.remove('unit-selected-mode');
    if (bottomBar) bottomBar.classList.remove('has-active-unit');
    return;
  }

  navView.classList.add('unit-active-hide');
  unitView.classList.remove('hidden');
  if (gameScreen) gameScreen.classList.add('unit-selected-mode');
  if (bottomBar) bottomBar.classList.add('has-active-unit');

  const def = UNITS[u.typeId];
  const rInfo = ROW_INFO[def.row] || ROW_INFO.mid;
  $('sel-portrait').src = getSpriteUrlForUnit(def);
  $('sel-name').textContent = `${def.isMega ? '🌟' : (def.legendary ? '★' : '')}${def.name} Lv.${def.lvl}`;
  $('sel-types').innerHTML = `${makeElBadge(def.atk)}${makePassiveBadge(def)}`;
  const pHint = def.passiveId === 'plain_troop'
    ? '常规战兵 · 扎实面板与属性克制'
    : (def.passiveTier >= 1
      ? `${def.passiveIcon}${def.passiveName}:${def.passiveShort}`
      : `升2阶解锁【${def.passiveName}】`);
  $('sel-stats').textContent = `${rInfo.icon}${rInfo.short} · ${pHint}`;

  const actCol = $('sel-actions');
  actCol.innerHTML = '';

  const isMatchCore = sim.isFamilyMegaEligible(def.family);
  if (def.isMega) {
    const doneTag = document.createElement('span');
    doneTag.className = 'mega-done-pill';
    doneTag.textContent = '★ MEGA终极形态';
    actCol.appendChild(doneTag);
  } else if (def.isMaxNormal && def.megaId && isMatchCore) {
    const activeOffer = sim.getMegaOfferForUnit(def.id);
    if (activeOffer) {
      const btnMega = document.createElement('button');
      btnMega.className = 'uact-btn mega';
      btnMega.disabled = sim.phase === 'battle';
      btnMega.textContent = '★ 本波可超进(免费)';
      btnMega.addEventListener('click', () => sim.megaEvolveOwned(u.uid));
      actCol.appendChild(btnMega);
    } else {
      const btnWait = document.createElement('button');
      btnWait.className = 'uact-btn mega-locked';
      btnWait.textContent = '本波轮休 · 下波上台';
      btnWait.addEventListener('click', () => sim.megaEvolveOwned(u.uid));
      actCol.appendChild(btnWait);
    }
  } else if (def.isMaxNormal) {
    const troopMax = document.createElement('span');
    troopMax.className = 'mega-lock-tag';
    troopMax.textContent = '已满级 Lv.100';
    actCol.appendChild(troopMax);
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
    const familyOnAltar = isMatchCore && sim.megaOffers.some(o => o && o.needId === def.familyMaxId);
    if (familyOnAltar) {
      const btnHot = document.createElement('button');
      btnHot.className = 'uact-btn mega-locked';
      btnHot.textContent = '★本局超进核心!升满超进';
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
    sim.sellOwned(u.uid);
    viewState.selectedOwnedId = null;
    syncAllHud();
  });
  actCol.appendChild(btnSell);
}

// ==================== 4. BOTTOM SHEETS ====================

const SHEET_IDS = ['drawer-army', 'drawer-altar', 'drawer-finder', 'drawer-scoreboard', 'drawer-menu'];
const NAV_BTN_IDS = ['btn-open-army', 'btn-open-altar', 'btn-open-finder'];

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
      return `${defEl.zh}×${t.count}${counterEl ? `(用${counterEl.zh})` : ''}`;
    }).join(' · ');
    $('army-threat-bar').textContent = `左邻主力：${summary} | 本局随机8核可超进，其余止步Lv.100`;
  } else {
    $('army-threat-bar').textContent = `出战 ${h.owned.length} 只 · 本局随机抽取8只限定核心可满级超进`;
  }

  if (h.owned.length === 0) {
    list.innerHTML = `<div style="padding:24px;text-align:center;color:#9d927c;font-size:12px;">暂无出战灵兽，点击上方野生园挑选灵兽契约（双击可快速契约）！</div>`;
    return;
  }

  const groups = new Map();
  for (const u of h.owned) {
    if (!groups.has(u.typeId)) groups.set(u.typeId, []);
    groups.get(u.typeId).push(u);
  }
  const sorted = [...groups.entries()].sort((a, b) => {
    const da = UNITS[a[0]], db = UNITS[b[0]];
    const coreA = sim.isFamilyMegaEligible(da.family);
    const coreB = sim.isFamilyMegaEligible(db.family);
    const altarReadyA = da.isMaxNormal && sim.getMegaOfferForUnit(da.id) ? 3 : (coreA && sim.megaOffers.some(o => o && o.needId === da.familyMaxId) ? 1 : 0);
    const altarReadyB = db.isMaxNormal && sim.getMegaOfferForUnit(db.id) ? 3 : (coreB && sim.megaOffers.some(o => o && o.needId === db.familyMaxId) ? 1 : 0);
    if (altarReadyA !== altarReadyB) return altarReadyB - altarReadyA;
    const evoA = da.next[0] && h.gold >= (UNITS[da.next[0]]?.cost || 999999) ? 1 : 0;
    const evoB = db.next[0] && h.gold >= (UNITS[db.next[0]]?.cost || 999999) ? 1 : 0;
    if (evoA !== evoB) return evoB - evoA;
    return ((db.isMega ? 50000 : 0) + (coreB ? 1500 : 0) + (db.legendary ? 10000 : 0) + db.lvl * 10 + b[1].length)
      - ((da.isMega ? 50000 : 0) + (coreA ? 1500 : 0) + (da.legendary ? 10000 : 0) + da.lvl * 10 + a[1].length);
  });

  for (const [typeId, arr] of sorted) {
    const def = UNITS[typeId];
    const rInfo = ROW_INFO[def.row] || ROW_INFO.mid;
    const nid = def.next[0];
    const nd = nid ? UNITS[nid] : null;
    const isMatchCore = sim.isFamilyMegaEligible(def.family);
    const activeOffer = def.isMaxNormal && def.megaId && isMatchCore ? sim.getMegaOfferForUnit(def.id) : null;
    const familyOnAltar = !def.isMega && isMatchCore && sim.megaOffers.some(o => o && o.needId === def.familyMaxId);
    const canOne = Boolean(nd && h.gold >= nd.cost && sim.phase === 'prep');
    const canMega = Boolean(activeOffer && sim.phase === 'prep');

    const card = document.createElement('div');
    card.className = `army-card${def.isMega ? ' is-mega' : (canMega ? ' mega-ready' : (canOne ? ' can-evo' : ''))}`;

    let btnAreaHtml = '';
    if (def.isMega) {
      btnAreaHtml = `<span class="mega-done-pill">★ MEGA满破</span>`;
    } else if (def.isMaxNormal) {
      if (activeOffer) {
        btnAreaHtml = `
          <button class="mini-mega-btn btn-mega-one" ${canMega ? '' : 'disabled'}>★ 免费超进!</button>
          <span class="muted-tag">→ ${activeOffer.megaName}</span>
        `;
      } else if (def.megaId && isMatchCore) {
        btnAreaHtml = `
          <span class="mega-lock-tag">本波轮休·下波上台</span>
          <span class="muted-tag">Lv.100 本局超进核</span>
        `;
      } else {
        btnAreaHtml = `
          <span class="mega-lock-tag">已满级 Lv.100</span>
          <span class="muted-tag">本局战术主力</span>
        `;
      }
    } else if (nd) {
      const tagHtml = isMatchCore
        ? (familyOnAltar ? '<span class="altar-hot-tag">★本波石台在位!</span>' : '<span class="mega-lock-tag">✦ 本局8大超进</span>')
        : '<span class="muted-tag">战术兵种 · 上限100</span>';
      btnAreaHtml = `
        <div class="army-btn-row">
          <button class="mini-gold-btn btn-up-one" ${canOne ? '' : 'disabled'}>${nd.isMaxNormal ? '升满' : '升1只'} ${nd.cost}G</button>
          ${arr.length > 1 ? `<button class="mini-gold-btn btn-up-all" ${canOne ? '' : 'disabled'}>全升×${arr.length}</button>` : ''}
        </div>
        <div class="army-btn-row">
          ${nd.next.length > 0 ? `<button class="mini-steel-btn btn-up-max" ${canOne ? '' : 'disabled'}>直冲满级</button>` : ''}
          ${tagHtml}
        </div>
      `;
    }

    card.innerHTML = `
      <div class="trade-card-main">
        <div class="portrait-frame mini"><img src="${getSpriteUrlForUnit(def)}" alt="" /></div>
        <div class="trade-card-left">
          <div class="trade-target">
            <span>${def.isMega ? '★' : (isMatchCore ? '✦' : '')}${def.name} Lv.${def.lvl}</span>
            ${arr.length > 1 ? `<span class="army-count-pill">×${arr.length}</span>` : ''}
            ${makeElBadge(def.atk)}
          </div>
          <div class="trade-need">${makePassiveBadge(def)} · ${rInfo.short} | HP ${def.hp.toLocaleString()} · DPS ${def.dps}</div>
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

// Full 7 Stone Pedestals MEGA Altar Drawer (Rotating THIS match's 8 randomly rolled MEGA cores!)
function renderAltarSheet() {
  const list = $('altar-slots-list');
  list.innerHTML = '';
  const amBtn = $('btn-auto-mega');
  amBtn.classList.toggle('on', sim.autoMega);
  amBtn.textContent = sim.autoMega ? '自动超进 开' : '自动超进 关';

  sim.megaOffers.forEach((offer, idx) => {
    if (!offer) return;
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
            <span>石台#${idx + 1} · ${megaDef.name}</span>
            ${makeElBadge(megaDef.atk)}
          </div>
          <div class="trade-need">需满级：<b>${offer.needName} (Lv.100)</b> ${ownsLower ? '<span class="altar-hot-tag">你有同族·快升满!</span>' : ''} · 超·${megaDef.passiveName}</div>
        </div>
      </div>
      <button class="${ready ? 'mini-mega-btn' : 'trade-btn'}" ${ready ? '' : 'disabled'}>
        ${match ? (sim.phase === 'prep' ? '★ 立即超进' : '备战期可超进') : (ownsLower ? '需先升满' : '未满级')}
      </button>
    `;
    const btn = card.querySelector('button');
    if (ready) btn.addEventListener('click', () => sim.executeMegaAltarSlot(idx));
    list.appendChild(card);
  });

  if (sim.restingMegaOffer) {
    const restDef = UNITS[sim.restingMegaOffer.megaId];
    const restNote = document.createElement('div');
    restNote.className = 'altar-dormant-note';
    restNote.textContent = `本局随机8大超进 · 本波7座石台全满 · 轮休第8核：【${restDef ? restDef.name : sim.restingMegaOffer.megaName}】（需满级 ${sim.restingMegaOffer.needName}，下波必定轮换上台）`;
    list.appendChild(restNote);
  }
}

function renderFinderSheet() {
  const options = ['random', ...ELEMENT_CYCLE];
  for (let slot = 0; slot < 2; slot++) {
    const grid = $(`finder-slot-${slot}`);
    grid.innerHTML = '';
    for (const opt of options) {
      const el = opt === 'random' ? { zh: '随机', color: '#f3d285' } : ELEMENTS[opt];
      const btn = document.createElement('button');
      btn.className = `finder-el-btn${sim.human.finders[slot] === opt ? ' active' : ''}`;
      btn.innerHTML = `<span class="finder-ico" style="color:${el.color}">${ELEMENT_SVGS[opt] || ELEMENT_SVGS.random}</span><span>${el.zh}</span>`;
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
  const hIdx = sim.humanIdx;
  const leftIdx = sim.getLeftNeighborIdx(hIdx);
  const rightIdx = sim.getRightNeighborIdx(hIdx);
  const focus = renderer ? renderer.getFocusedZone() : { mode: 'lane', laneIdx: hIdx };
  for (const p of sim.players) {
    const row = document.createElement('div');
    const isViewing = focus.mode === 'lane' && focus.laneIdx === p.idx;
    row.className = `sb-row${p.isHuman ? ' me' : ''}${isViewing ? ' viewing' : ''}${p.dead ? ' dead' : ''}`;
    let relHtml = '';
    if (!p.isHuman && !p.dead && sim.config.mode !== 'survival') {
      if (p.idx === leftIdx) relHtml = `<span class="sb-rel left">攻我</span>`;
      else if (p.idx === rightIdx) relHtml = `<span class="sb-rel right">我攻</span>`;
    }
    row.innerHTML = `
      <span class="sb-dot" style="background:${PLAYER_COLORS[p.idx]}"></span>
      <span class="sb-name">P${p.idx + 1} ${p.name} · <small style="opacity:.75">${p.biome.name}</small></span>
      ${relHtml}
      <span class="sb-lives">${p.dead ? 'DEAD' : `♥${p.lives}`}</span>
    `;
    row.addEventListener('click', () => {
      sfx.click();
      closeAllSheets();
      focusLane(p.idx);
    });
    list.appendChild(row);
  }
}

// ==================== 5. NON-BLOCKING DOCKED WILD INSPECT BAR ====================

function showWildPopup(w) {
  viewState.selectedWildId = w.uid;
  viewState.selectedOwnedId = null;
  const def = UNITS[w.typeId];
  const megaDef = sim.getMatchMegaDefForUnit(def);
  const onAltarNow = Boolean(megaDef) && sim.megaOffers.some(o => o && o.needId === def.familyMaxId);
  $('wp-portrait').src = getSpriteUrlForUnit(def);
  $('wp-name').textContent = `${def.legendary ? '★ ' : (megaDef ? '✦ ' : '')}${def.name}`;
  $('wp-types').innerHTML = `${makeElBadge(def.atk)}${def.def !== def.atk ? makeElBadge(def.def, '防') : ''}`;
  $('wp-role-row').innerHTML = `${makeRowBadge(def.row, def.roleTag)}${makePassiveBadge(def)}`;
  $('wp-stats').textContent = `HP ${def.hp} · DPS ${def.dps} · 射程${def.range} · 再点精灵或右侧按钮立即契约`;
  const passiveLine = def.passiveId === 'plain_troop'
    ? `<b>常规战兵：</b>${def.passiveDesc}`
    : `<b>特性【${def.passiveName}】</b>${def.passiveDesc}`;
  $('wp-skill-box').innerHTML =
    passiveLine
    + (megaDef
      ? ` <span style="color:#ffe28a">★ 本局8大超进核心 → <b>${megaDef.name}</b>${onAltarNow ? ' (本波在台!)' : ' (下波上台)'}</span>`
      : '');

  const catchBtn = $('btn-catch-wild');
  const legendBlocked = def.legendary && sim.human.hasLegendary;
  catchBtn.disabled = legendBlocked || sim.human.gold < def.catchCost;
  catchBtn.textContent = legendBlocked ? '神印已满' : `契约 ${def.catchCost}G (${def.catchRate}%)`;

  $('wild-popup').classList.remove('hidden');
  $('game-screen')?.classList.add('wild-inspect-mode');
  syncAllHud(false);
}

function hideWildPopup() {
  viewState.selectedWildId = null;
  $('wild-popup').classList.add('hidden');
  $('game-screen')?.classList.remove('wild-inspect-mode');
}

// ==================== 6. SEAMLESS FULL-WORLD CAMERA, PINCH-ZOOM & TOUCH CONTROLS ====================

function focusLane(laneIdx) {
  hideWildPopup();
  if (sim && laneIdx !== sim.humanIdx) viewState.selectedOwnedId = null;
  if (renderer) renderer.focusLane(laneIdx);
  syncAllHud(false);
}

function focusPlaza() {
  hideWildPopup();
  viewState.selectedOwnedId = null;
  if (renderer) renderer.focusPlaza();
  syncAllHud(false);
}

function focusFullWorld() {
  hideWildPopup();
  viewState.selectedOwnedId = null;
  if (renderer) renderer.focusFullWorld();
  syncAllHud(false);
}

function wireGameControls() {
  $('sheet-backdrop').addEventListener('click', () => { sfx.click(); closeAllSheets(); });

  $('btn-skip-prep').addEventListener('click', () => { sfx.click(); sim.skipPrep(); });
  const SPEED_STEPS = [0.75, 1, 1.5, 2];
  $('btn-speed').addEventListener('click', () => {
    sfx.click();
    const curIdx = SPEED_STEPS.indexOf(sim.speedMult);
    sim.speedMult = SPEED_STEPS[(curIdx + 1) % SPEED_STEPS.length];
    $('btn-speed').textContent = `${sim.speedMult}X`;
  });
  const fsBtn = $('btn-fullscreen');
  if (fsBtn) fsBtn.addEventListener('click', () => { sfx.click(); toggleFullscreen(); });
  const exitImmBtn = $('btn-exit-immersive');
  if (exitImmBtn) exitImmBtn.addEventListener('click', () => { sfx.click(); setImmersiveCleanMode(false); });
  $('btn-top-menu').addEventListener('click', () => { sfx.click(); openSheet('drawer-menu', null); });

  $('btn-toggle-scoreboard').addEventListener('click', () => {
    sfx.click();
    openSheet('drawer-scoreboard', null, renderScoreboardSheet);
  });
  const isWideAutoMinimap = () =>
    window.matchMedia('(min-width: 960px) and (min-height: 580px) and (orientation: landscape)').matches;
  $('btn-toggle-map').addEventListener('click', () => {
    sfx.click();
    const mm = $('minimap-panel');
    if (isWideAutoMinimap()) {
      mm.classList.toggle('user-collapsed');
    } else {
      mm.classList.toggle('open');
    }
  });
  $('btn-close-map').addEventListener('click', () => {
    sfx.click();
    const mm = $('minimap-panel');
    if (isWideAutoMinimap()) mm.classList.add('user-collapsed');
    else mm.classList.remove('open');
  });

  // One-Handed Full-World Zoom Controls
  $('btn-zoom-in').addEventListener('click', () => {
    sfx.click();
    renderer.zoomByFactor(1.38);
    syncCameraUi();
  });
  $('btn-zoom-out').addEventListener('click', () => {
    sfx.click();
    renderer.zoomByFactor(1 / 1.38);
    syncCameraUi();
  });
  $('btn-zoom-reset').addEventListener('click', () => {
    sfx.click();
    focusLane(sim.humanIdx);
  });
  $('btn-zoom-world').addEventListener('click', () => {
    sfx.click();
    if (renderer.isNearFullWorld()) focusLane(sim.humanIdx);
    else focusFullWorld();
  });

  $('btn-cam-home').addEventListener('click', () => { sfx.click(); focusLane(sim.humanIdx); $('minimap-panel').classList.remove('open'); });
  $('btn-cam-left').addEventListener('click', () => { sfx.click(); focusLane(sim.getLeftNeighborIdx(sim.humanIdx)); $('minimap-panel').classList.remove('open'); });
  $('btn-cam-plaza').addEventListener('click', () => { sfx.click(); focusPlaza(); $('minimap-panel').classList.remove('open'); });
  $('btn-cam-world').addEventListener('click', () => { sfx.click(); focusFullWorld(); $('minimap-panel').classList.remove('open'); });
  $('btn-return-home').addEventListener('click', () => { sfx.click(); focusLane(sim.humanIdx); });

  $('minimap-canvas').addEventListener('pointerdown', e => {
    const rect = e.target.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * e.target.width;
    const my = ((e.clientY - rect.top) / rect.height) * e.target.height;
    const wpt = renderer.minimapClickToWorld(mx, my);
    sfx.click();
    const hit = worldPointToZone(wpt.x, wpt.y);
    if (hit.laneIdx >= 0) {
      focusLane(hit.laneIdx);
    } else if (hit.zone === 'plaza') {
      renderer.focusWorldPoint(wpt.x, wpt.y, renderer.plazaFitScale);
      syncCameraUi();
    } else {
      renderer.focusWorldPoint(wpt.x, wpt.y, Math.max(renderer.camScale, renderer.laneFitScale * 0.85));
      syncCameraUi();
    }
    $('minimap-panel').classList.remove('open');
  });

  $('btn-open-army').addEventListener('click', () => { sfx.click(); openSheet('drawer-army', 'btn-open-army', renderArmySheet); });
  $('btn-open-finder').addEventListener('click', () => { sfx.click(); openSheet('drawer-finder', 'btn-open-finder', renderFinderSheet); });
  $('btn-open-altar').addEventListener('click', () => { sfx.click(); openSheet('drawer-altar', 'btn-open-altar', renderAltarSheet); });

  $('btn-goto-plaza').addEventListener('click', () => {
    sfx.click();
    closeAllSheets();
    const focus = renderer.getFocusedZone();
    if (focus.mode === 'plaza' && !renderer.isNearFullWorld()) focusLane(sim.humanIdx);
    else focusPlaza();
  });

  $('btn-world-overview').addEventListener('click', () => {
    sfx.click();
    closeAllSheets();
    if (renderer.isNearFullWorld()) focusLane(sim.humanIdx);
    else focusFullWorld();
  });

  $('btn-deselect-unit').addEventListener('click', () => {
    sfx.click();
    viewState.selectedOwnedId = null;
    syncAllHud(false);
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

  $('btn-menu-codex').addEventListener('click', () => { sfx.click(); closeAllSheets(); renderCodexModal(); $('modal-codex').classList.remove('hidden'); });
  $('btn-menu-types').addEventListener('click', () => { sfx.click(); closeAllSheets(); $('modal-types').classList.remove('hidden'); });
  $('btn-menu-arrange').addEventListener('click', () => { closeAllSheets(); sim.autoArrangeFormation(); });
  const menuFsBtn = $('btn-menu-fullscreen');
  if (menuFsBtn) menuFsBtn.addEventListener('click', () => { sfx.click(); closeAllSheets(); toggleFullscreen(); });
  $('btn-mute').addEventListener('click', () => { toggleMute(); });
  $('btn-back-lobby').addEventListener('click', () => {
    sfx.click();
    closeAllSheets();
    if (rafId) cancelAnimationFrame(rafId);
    $('game-screen').classList.remove('active');
    $('lobby-screen').classList.add('active');
  });

  $('btn-close-wild').addEventListener('click', () => { sfx.click(); hideWildPopup(); });
  const doCatchSelectedWild = () => {
    if (!viewState.selectedWildId) return;
    const targetId = viewState.selectedWildId;
    viewState.lastTapWildId = null;
    sim.catchWild(targetId);
    hideWildPopup();
  };
  $('btn-catch-wild').addEventListener('click', doCatchSelectedWild);
  const wpInfoCol = document.querySelector('#wild-popup .wp-info-col');
  if (wpInfoCol) wpInfoCol.addEventListener('click', doCatchSelectedWild);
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

  // === MULTI-TOUCH PINCH-TO-ZOOM + FULL-WORLD PAN + WHEEL ZOOM + EFFORTLESS CREATURE CATCH ===
  const canvas = $('game-canvas');
  const activePointers = new Map();
  let pinchState = null;
  let panPointerId = null;
  let panLastX = 0;
  let panLastY = 0;
  let panDistMoved = 0;
  let panDownWorldPt = null;

  canvas.addEventListener('wheel', e => {
    if (!sim || !renderer) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.16 : 0.86;
    renderer.zoomByFactor(factor, e.clientX, e.clientY);
    syncCameraUi();
  }, { passive: false });

  canvas.addEventListener('touchstart', e => {
    if (e.touches.length <= 2) e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('pointerdown', e => {
    if (!sim || !renderer) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 2 fingers -> smooth Pinch-to-Zoom (all the way out to Full 10-Biome World OR in to 2.6×!)
    if (activePointers.size === 2) {
      viewState.draggingUid = null;
      panPointerId = null;
      const pts = [...activePointers.values()];
      pinchState = {
        startDist: Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
        startScale: renderer.camScale,
        lastMidX: (pts[0].x + pts[1].x) * 0.5,
        lastMidY: (pts[0].y + pts[1].y) * 0.5,
      };
      return;
    }

    const pt = renderer.screenToWorld(e.clientX, e.clientY);
    const isOverview = renderer.isNearFullWorld();
    const camS = Math.max(0.14, renderer.camScale);

    // 1. Hidden Mystic Egg Tap ANYWHERE on the entire 3256x2480 world map!
    if (sim.mysticEgg && sim.mysticEgg.active) {
      const ew = zoneLocalToWorld(sim.mysticEgg.zone, sim.mysticEgg.x, sim.mysticEgg.y);
      const hitRadius = Math.max(40, 32 / camS);
      if (Math.hypot(pt.x - ew.x, pt.y - ew.y) <= hitRadius) {
        sim.claimMysticEggByHuman();
        return;
      }
    }

    // 2. Direct world interactions whenever not zoomed all the way out to 10-lane overview!
    if (!isOverview) {
      // 2a. 7 Rotating MEGA Pedestals in Central Plaza
      if (sim.config.megaAltar && sim.megaOffers.length === 7) {
        const pedRadius = Math.max(48, 30 / camS);
        for (let i = 0; i < 7; i++) {
          const ped = PLAZA_PEDESTALS_WORLD[i];
          if (Math.hypot(pt.x - ped.x, pt.y - (ped.y - 6)) <= pedRadius) {
            sim.executeMegaAltarSlot(i);
            return;
          }
        }
      }

      // 2b. Central Plaza Hexagram Boss Info
      if (Math.hypot(pt.x - PLAZA_HEX_WORLD.x, pt.y - PLAZA_HEX_WORLD.y) <= 118) {
        sfx.click();
        if (sim.wave < sim.bossUnlockWave || !sim.plazaBoss) {
          showBroadcast(`⚡ 遗迹魔窟：第 ${sim.bossUnlockWave} 波起，每波都会派出越来越强的霸主杀入全部存活玩家战场决出胜负！`);
        } else {
          const b = sim.plazaBoss;
          showBroadcast(`☠ 第${sim.wave}波【${b.title}】HP ${b.maxHp.toLocaleString()} · 攻 ${b.dmg} · 突防扣 ${b.leakLives} 命 · 击杀奖 ${b.goldReward}G`);
        }
        return;
      }

      // 2c. Human Arena Interactions (generous screen-space touch radius >= 34 CSS px!)
      const hit = worldPointToZone(pt.x, pt.y);
      if (hit.laneIdx === sim.humanIdx) {
        const lx = hit.lx;
        const ly = hit.ly;

        // Finder Totems
        const totemRadius = Math.max(34, 24 / camS);
        for (let i = 0; i < 2; i++) {
          const t = ZONES.totems[i];
          if (Math.hypot(lx - t.x, ly - t.y) <= totemRadius) {
            sfx.click();
            openSheet('drawer-finder', 'btn-open-finder', renderFinderSheet);
            return;
          }
        }

        // Wild Creatures:
        // - Sticky priority for currently selected wild creature so 2nd tap NEVER drifts to a neighbor!
        // - Tap 1 selects & opens docked non-blocking bottom bar; Tap 2 (at ANY speed!) immediately catches!
        let bestWild = null;
        if (viewState.selectedWildId) {
          const selW = sim.human.wilds.find(w => w.uid === viewState.selectedWildId);
          const stickyRadius = Math.max(58, 42 / camS);
          if (selW && Math.hypot(lx - selW.x, ly - selW.y) <= stickyRadius) {
            bestWild = selW;
          }
        }
        if (!bestWild) {
          let bestWDist = Math.max(48, 34 / camS);
          for (const w of sim.human.wilds) {
            const d = Math.hypot(lx - w.x, ly - w.y);
            if (d < bestWDist) { bestWDist = d; bestWild = w; }
          }
        }

        if (bestWild) {
          sim.pokeWild(bestWild.uid);
          const now = performance.now();
          const alreadySelected = viewState.selectedWildId === bestWild.uid;
          const quickDoubleTap = viewState.lastTapWildId === bestWild.uid && (now - viewState.lastTapTime < 800);
          if (alreadySelected || quickDoubleTap) {
            viewState.lastTapWildId = null;
            sim.catchWild(bestWild.uid);
            hideWildPopup();
          } else {
            viewState.lastTapWildId = bestWild.uid;
            viewState.lastTapTime = now;
            sfx.selectUnit();
            showWildPopup(bestWild);
          }
          return;
        }

        // Owned Creatures (tap select, double-tap evolve/MEGA, drag formation in Prep)
        if (sim.phase === 'prep') {
          let bestOwned = null;
          let bestODist = Math.max(48, 34 / camS);
          for (const u of sim.human.owned) {
            const d = Math.hypot(lx - u.x, ly - u.y);
            if (d < bestODist) { bestODist = d; bestOwned = u; }
          }
          if (bestOwned) {
            const now = performance.now();
            if (viewState.lastTapOwnedId === bestOwned.uid && now - viewState.lastTapOwnedTime < 550) {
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
              sfx.selectUnit();
            }
            hideWildPopup();
            viewState.selectedOwnedId = bestOwned.uid;
            viewState.draggingUid = bestOwned.uid;
            viewState.dragMoved = false;
            syncAllHud(false);
            return;
          }
        }
      }
    }

    // 3. Single-finger seamless pan across the ENTIRE 10-Biome World Map!
    panPointerId = e.pointerId;
    panLastX = e.clientX;
    panLastY = e.clientY;
    panDistMoved = 0;
    panDownWorldPt = pt;
  });

  canvas.addEventListener('pointermove', e => {
    if (!sim || !renderer) return;
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointers.size === 2 && pinchState) {
      const pts = [...activePointers.values()];
      const curDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;
      renderer.panByScreenDelta(midX - pinchState.lastMidX, midY - pinchState.lastMidY);
      renderer.setZoomScale(pinchState.startScale * (curDist / pinchState.startDist), midX, midY);
      pinchState.lastMidX = midX;
      pinchState.lastMidY = midY;
      syncCameraUi();
      return;
    }

    if (viewState.draggingUid && sim.phase === 'prep') {
      const u = sim.human.owned.find(o => o.uid === viewState.draggingUid);
      if (!u) return;
      const pt = renderer.screenToWorld(e.clientX, e.clientY);
      const rH = LANE_RECTS[sim.humanIdx] || LANE_RECTS[0];
      const lx = pt.x - rH.x;
      const ly = pt.y - rH.y;
      u.x = Math.max(ZONES.battleLeft + 24, Math.min(ZONES.battleRight - 24, lx));
      u.y = Math.max(ZONES.battleTop + 16, Math.min(ZONES.battleBottom - 16, ly));
      viewState.dragMoved = true;
      return;
    }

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
      if (panDistMoved < 10 && panDownWorldPt) {
        // When zoomed far out (Full World Overview), a quick tap on ANY arena or Plaza smoothly zooms right into it!
        if (renderer.isNearFullWorld()) {
          const hit = worldPointToZone(panDownWorldPt.x, panDownWorldPt.y);
          if (hit.laneIdx >= 0) {
            sfx.click();
            focusLane(hit.laneIdx);
          } else if (hit.zone === 'plaza') {
            sfx.click();
            focusPlaza();
          }
        } else {
          hideWildPopup();
          viewState.selectedOwnedId = null;
          syncAllHud(false);
        }
      }
      panPointerId = null;
      panDownWorldPt = null;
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
  broadcastTimeout = setTimeout(() => el.classList.add('hidden'), 3400);
}

function showGameOver(won, rank) {
  $('go-title').textContent = won ? '🏆 荣耀夺冠 · 暗渊主宰！' : `☠ 防线陷落 · 第 ${rank} 名`;
  $('go-desc').textContent = won
    ? `你在【${MODE_LABELS[sim.config.mode]}】中顶住第10波起的魔窟霸主并击败全部对手，坚守至第 ${sim.wave} 波！`
    : `你在第 ${sim.wave} 波防线崩溃，合理升满 Lv.100 把握 7 格祭坛超进迎战后期魔窟霸主吧！`;
  $('go-stats').innerHTML = `
    <div class="go-stat-box"><div class="go-stat-val">第 ${sim.wave} 波</div><div class="go-stat-lbl">坚持波次</div></div>
    <div class="go-stat-box"><div class="go-stat-val">${sim.totalCaught} 只 / ${sim.totalMegas} 超进</div><div class="go-stat-lbl">契约 / MEGA</div></div>
    <div class="go-stat-box"><div class="go-stat-val">${sim.bossesSlain} 霸主 / ${sim.eggsFound} 蛋</div><div class="go-stat-lbl">斩杀 / 寻蛋</div></div>
  `;
  $('modal-gameover').classList.remove('hidden');
}

initLobby();
