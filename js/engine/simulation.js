import {
  ELEMENTS,
  ELEMENT_CYCLE,
  BERRY_TECH_TYPES,
  POKEBALL_EXCLUSIVES,
  WILD_POOLS,
  TRADE_SLOTS,
  SURVIVAL_WAVES,
  UNITS,
  getTypeMultiplier,
} from '../data/w3x_data.js';
import { ZONES, LANE_W, LANE_H } from './renderer.js';
import { sfx } from './audio.js';
import {
  resolveVisualSchool,
  SCHOOL_STYLE,
  pushVfx,
  spawnElementalImpact,
  stepVfxList,
} from './vfx.js';

const AI_NAMES = [
  '我方训练师', '暗影猎手', '雷霆领主', '霜寒领主', '炎魔战神',
  '虚空行者', '龙骑士', '深渊术士', '苍翠贤者', '血刃统帅',
];

let NEXT_UID = 1;
function uid() { return NEXT_UID++; }

function rand(min, max) { return min + Math.random() * (max - min); }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
function pickWeighted(pool) {
  let total = 0;
  for (const item of pool) total += item.w;
  let r = Math.random() * total;
  for (const item of pool) {
    r -= item.w;
    if (r <= 0) return item.id;
  }
  return pool[0].id;
}

export class GameSimulation {
  constructor(config, callbacks = {}) {
    this.config = {
      mode: config.mode || 'fast_duel',       // 'survival' | 'fast_duel' | 'duel'
      income: Number(config.income || 300),   // 150 | 200 | 250 | 300
      lives: Number(config.lives || 40),      // 20 | 30 | 40
      pace: config.pace || 'average',         // 'slow' | 'average' | 'fast' | 'super_fast'
      trade: config.trade !== false,          // true | false
      hunt: config.hunt !== false,            // true | false
    };
    this.cb = callbacks;

    // Exact timing constants from scripts_war3map.j (L8096..L8183)
    const paceMap = {
      slow:       { initPrep: 60, wavePrep: 30 },
      average:    { initPrep: 40, wavePrep: 25 },
      fast:       { initPrep: 20, wavePrep: 20 },
      super_fast: { initPrep: 15, wavePrep: 10 },
    };
    const pTiming = paceMap[this.config.pace] || paceMap.average;
    this.tradeBonusSec = this.config.trade ? 5 : 0;
    this.initPrepSec = pTiming.initPrep;
    this.wavePrepSec = pTiming.wavePrep + this.tradeBonusSec;

    // Exact mode parameters from scripts_war3map.j (Jj / cj / gj)
    if (this.config.mode === 'fast_duel') {
      this.startGold = 2500;
      this.startWilds = 25;
      this.incomeCapWave = 25;
      this.interestPct = 2; // code: set T=2 (display 1-2%)
    } else if (this.config.mode === 'duel') {
      this.startGold = 400;
      this.startWilds = 15;
      this.incomeCapWave = 50;
      this.interestPct = 5;
    } else {
      // survival
      this.startGold = 600;
      this.startWilds = 25;
      this.incomeCapWave = 50;
      this.interestPct = 10;
    }

    this.wave = 1;
    this.phase = 'prep'; // 'prep' | 'battle' | 'gameover'
    this.timer = this.initPrepSec;
    this.speedMult = 1;
    this.autoTrade = true;
    this.totalInterestEarned = 0;
    this.totalCaught = 0;
    this.totalTrades = 0;
    this.pokeballsFound = 0;
    this.goldReserve = 0; // Interest protection reserve for smart batch upgrading!

    this.tradeOffers = [];
    this.pokeball = null;
    this.aiPokeballTimer = 0;

    // Initialize all 10 players (index 0 = human, 1..9 = AI)
    this.players = [];
    for (let i = 0; i < 10; i++) {
      this.players.push(this._createPlayer(i));
    }

    // Rotate initial Trade Zone & spawn initial Pokeball
    if (this.config.trade) this._rotateTradeZone();
    if (this.config.hunt) this._spawnPokeball();

    // Let AI players do their opening shopping spree right away so spectating them looks authentic!
    for (let i = 1; i < 10; i++) {
      this._runAIPrep(this.players[i], true);
    }

    this._broadcast(
      this.config.mode === 'fast_duel'
        ? `极速决斗开局！初始 2,500 金 · 野生区已刷新 25 只精灵 · ${this.initPrepSec}秒后开波！`
        : `战局开始！${this.initPrepSec}秒后第 1 波来袭！`
    );
  }

  _createPlayer(idx) {
    // Each AI specializes in 2 preferred elements so players can scout & counter them!
    const aiPrefA = ELEMENT_CYCLE[(idx * 2) % 7];
    const aiPrefB = ELEMENT_CYCLE[(idx * 2 + 3) % 7];
    const tech = {};
    for (const el of ELEMENT_CYCLE) {
      tech[el] = { hp: 0, aspd: 0, armor: 0, mspd: 0 };
    }
    const p = {
      idx,
      name: AI_NAMES[idx],
      isHuman: idx === 0,
      dead: false,
      lives: this.config.lives,
      gold: this.startGold,
      berry: 0,
      harvesters: 0,
      harvesterTick: 0,
      hasLegendary: false,
      finders: idx === 0 ? ['random', 'random'] : [aiPrefA, aiPrefB],
      tech,
      wilds: [],
      owned: [],
      clones: [],
      enemies: [],
      projectiles: [],
      vfx: [],
      floatTexts: [],
      pendingPokeballUnits: [],
    };
    this._spawnWildsForPlayer(p, this.startWilds);
    return p;
  }

  get human() { return this.players[0]; }

  // Find active left neighbor (who attacks player idx) and right neighbor (whom player idx attacks)
  getLeftNeighborIdx(idx) {
    for (let step = 1; step < 10; step++) {
      const cand = (idx - step + 10) % 10;
      if (!this.players[cand].dead) return cand;
    }
    return idx;
  }

  getRightNeighborIdx(idx) {
    for (let step = 1; step < 10; step++) {
      const cand = (idx + step) % 10;
      if (!this.players[cand].dead) return cand;
    }
    return idx;
  }

  _pickWildIdForFinder(finderType) {
    const el = finderType === 'random'
      ? ELEMENT_CYCLE[randInt(0, ELEMENT_CYCLE.length - 1)]
      : finderType;
    const pool = WILD_POOLS[el] || WILD_POOLS.fire;
    return pickWeighted(pool);
  }

  _spawnWildsForPlayer(p, count) {
    // Cap wild pen crowding at 36 so it stays rich and dense like PC without overlapping into soup
    const maxWilds = 36;
    for (let i = 0; i < count; i++) {
      if (p.wilds.length >= maxWilds) break;
      const fType = p.finders[i % 2];
      const typeId = this._pickWildIdForFinder(fType);
      const def = UNITS[typeId];
      if (!def) continue;
      // Spread nicely across the entire Upper Wild Pen avoiding the 2 stone pedestals
      let wx = rand(ZONES.wallLeft + 34, ZONES.wallRight - 34);
      let wy = rand(ZONES.wildTop + 26, ZONES.wildBottom - 16);
      for (let attempt = 0; attempt < 12; attempt++) {
        const nearTotem = ZONES.totems.some(t => Math.hypot(wx - t.x, wy - t.y) < 58);
        const nearOther = p.wilds.some(w => Math.hypot(wx - w.x, wy - w.y) < 46);
        if (!nearTotem && !nearOther) break;
        wx = rand(ZONES.wallLeft + 34, ZONES.wallRight - 34);
        wy = rand(ZONES.wildTop + 26, ZONES.wildBottom - 16);
      }
      p.wilds.push({
        uid: uid(),
        typeId,
        x: wx,
        y: wy,
        vx: 0,
        vy: 0,
        wanderTimer: rand(0.8, 3.5),
        hp: def.hp,
        maxHp: def.hp,
        animSeed: Math.random() * 10,
        hitFlash: 0,
      });
    }
  }

  _rotateTradeZone() {
    this.tradeOffers = TRADE_SLOTS.map((slotChoices, slotIdx) => {
      const pick = slotChoices[randInt(0, slotChoices.length - 1)];
      return { slotIdx, ...pick };
    });
  }

  _spawnPokeball() {
    // 45% chance in Central Plaza (iconic!), 55% chance in one of the alive lanes!
    const alive = this.players.filter(p => !p.dead);
    const inPlaza = Math.random() < 0.45 || alive.length === 0;
    if (inPlaza) {
      this.pokeball = {
        active: true,
        zone: 'plaza',
        x: rand(220, 740),
        y: rand(165, 585),
        revealed: false,
      };
    } else {
      const targetP = alive[randInt(0, alive.length - 1)];
      const inWild = Math.random() < 0.5;
      this.pokeball = {
        active: true,
        zone: `lane_${targetP.idx}`,
        x: rand(ZONES.wallLeft + 55, ZONES.wallRight - 55),
        y: inWild ? rand(ZONES.wildTop + 35, ZONES.wildBottom - 25) : rand(ZONES.battleTop + 40, ZONES.battleBottom - 40),
        revealed: false,
      };
    }
    // AI will try to claim it after 22~38s if human hasn't hunted it yet
    this.aiPokeballTimer = rand(22, 38);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  // ==================== HUMAN PLAYER ACTIONS ====================

  setFinderType(slotIdx, elKey) {
    if (slotIdx !== 0 && slotIdx !== 1) return;
    this.human.finders[slotIdx] = elKey;
    sfx.click();
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  catchWild(wildUid) {
    const p = this.human;
    const idx = p.wilds.findIndex(w => w.uid === wildUid);
    if (idx < 0) return { ok: false, reason: '目标已消失' };
    const w = p.wilds[idx];
    const def = UNITS[w.typeId];
    if (def.legendary && p.hasLegendary) {
      sfx.catchFail();
      this._addFloat(p, w.x, w.y - 16, '神兽位已满 (1/1)!', '#ff7575', true);
      return { ok: false, reason: '每人限抓 1 只神兽（无大师球）' };
    }
    if (p.gold < def.catchCost) {
      sfx.catchFail();
      this._addFloat(p, w.x, w.y - 16, '金币不足!', '#ffd166', true);
      return { ok: false, reason: '金币不足' };
    }

    // Exact w3x capture probability roll + kinetic Pokeball throw arc animation!
    const roll = randInt(1, 100);
    p.wilds.splice(idx, 1);

    // Visual flying Pokeball arc from bottom center of Wild Pen to target
    p.vfx.push({
      kind: 'orb_throw',
      x: (ZONES.wallLeft + ZONES.wallRight) * 0.5,
      y: ZONES.fenceY - 6,
      x2: w.x,
      y2: w.y,
      life: 0.28,
      maxLife: 0.28,
    });

    if (roll <= def.catchRate) {
      p.gold -= def.catchCost;
      if (def.legendary) p.hasLegendary = true;
      const unit = this._addOwnedUnit(p, w.typeId, def.catchCost);
      this.totalCaught++;
      sfx.catchOk();
      p.vfx.push({ kind: 'ring', x: w.x, y: w.y, r: 48, color: def.legendary ? '#e0aaff' : '#52d68a', life: 0.48, maxLife: 0.48, lineWidth: 3 });
      p.vfx.push({ kind: 'beam', x: w.x, y: w.y, x2: unit.x, y2: unit.y, color: def.legendary ? '#ffd98a' : '#72efdd', life: 0.42, maxLife: 0.42 });
      p.vfx.push({ kind: 'pillar', x: unit.x, y: unit.y, color: def.legendary ? '#e0aaff' : '#52d68a', life: 0.55, maxLife: 0.55 });
      this._spawnSparks(p, w.x, w.y, def.legendary ? '#ffd98a' : '#72efdd', 10);
      this._addFloat(p, unit.x, unit.y - 22, `捕获 ${def.name}!`, def.legendary ? '#ffd98a' : '#7ef2a6', true);
      if (def.legendary) {
        if (this.cb.onShake) this.cb.onShake(7);
        this._broadcast(`★ 传说降临！你成功捕获了神兽【${def.name}】！`);
      }
      if (this.cb.onHudDirty) this.cb.onHudDirty();
      return { ok: true, unit };
    } else {
      sfx.catchFail();
      p.vfx.push({ kind: 'ring', x: w.x, y: w.y, r: 36, color: '#ff6b6b', life: 0.38, maxLife: 0.38, lineWidth: 2.5 });
      this._spawnSparks(p, w.x, w.y, '#ff6b6b', 8);
      this._addFloat(p, w.x, w.y - 18, '挣脱逃跑!', '#ff8080', true);
      if (this.cb.onHudDirty) this.cb.onHudDirty();
      return { ok: false, reason: '逃跑了' };
    }
  }

  throwRock(wildUid) {
    const p = this.human;
    const idx = p.wilds.findIndex(w => w.uid === wildUid);
    if (idx < 0) return false;
    const w = p.wilds[idx];
    p.wilds.splice(idx, 1);
    sfx.click();
    p.vfx.push({ kind: 'ring', x: w.x, y: w.y, r: 24, color: '#a8b5c4', life: 0.3, maxLife: 0.3 });
    this._addFloat(p, w.x, w.y - 12, '已驱赶', '#adb5bd', false);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  _addOwnedUnit(p, typeId, investedGold) {
    const def = UNITS[typeId];
    const isRanged = def.range >= 220;
    // Smart default formation: Melee/Tank upfront (near bottom enemy spawn!), Ranged/DPS further back (near top fence)
    const targetY = isRanged
      ? rand(ZONES.battleTop + 24, ZONES.battleTop + 100)
      : rand(ZONES.battleTop + 115, ZONES.enemySpawnTop - 16);
    let ux = rand(ZONES.battleLeft + 48, ZONES.battleRight - 48);
    let uy = targetY;
    for (let attempt = 0; attempt < 12; attempt++) {
      if (!p.owned.some(o => Math.hypot(o.x - ux, o.y - uy) < 48)) break;
      ux = rand(ZONES.battleLeft + 48, ZONES.battleRight - 48);
      uy = isRanged
        ? rand(ZONES.battleTop + 24, ZONES.battleTop + 105)
        : rand(ZONES.battleTop + 110, ZONES.enemySpawnTop - 16);
    }
    const maxHp = this._calcMaxHp(p, def);
    const u = {
      uid: uid(),
      typeId,
      x: ux,
      y: uy,
      hp: maxHp,
      maxHp,
      invested: investedGold ?? def.cost,
      animSeed: Math.random() * 10,
      hitFlash: 0,
    };
    p.owned.push(u);
    return u;
  }

  evolveOwned(unitUid, nextTypeId, silent = false) {
    const p = this.human;
    const u = p.owned.find(o => o.uid === unitUid);
    if (!u || this.phase === 'battle') return false;
    const curDef = UNITS[u.typeId];
    if (!curDef || !curDef.next.includes(nextTypeId)) return false;
    const nextDef = UNITS[nextTypeId];
    if (!nextDef) return false;
    if (p.gold < nextDef.cost) {
      if (!silent) {
        sfx.catchFail();
        this._addFloat(p, u.x, u.y - 16, '金币不足!', '#ffd166', true);
      }
      return false;
    }
    p.gold -= nextDef.cost;
    u.invested += nextDef.cost;
    u.typeId = nextTypeId;
    u.maxHp = this._calcMaxHp(p, nextDef);
    u.hp = u.maxHp;
    if (!silent) sfx.evolve();
    p.vfx.push({ kind: 'pillar', x: u.x, y: u.y, color: '#ffd98a', life: 0.58, maxLife: 0.58 });
    p.vfx.push({ kind: 'ring', x: u.x, y: u.y, r: 54, color: '#ffd98a', life: 0.52, maxLife: 0.52, lineWidth: 3 });
    this._spawnSparks(p, u.x, u.y - 10, '#ffe082', 8);
    this._addFloat(p, u.x, u.y - 24, `✦ 进化 ${nextDef.name} Lv.${nextDef.lvl}!`, '#ffe082', true);
    if (!silent && this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  // Chain-evolve ONE unit as many steps as gold (respecting reserve) allows!
  evolveOwnedMax(unitUid, respectReserve = false) {
    const p = this.human;
    const u = p.owned.find(o => o.uid === unitUid);
    if (!u || this.phase === 'battle') return 0;
    const floor = respectReserve ? this.goldReserve : 0;
    let steps = 0;
    while (steps < 12) {
      const d = UNITS[u.typeId];
      const nid = d?.next?.[0];
      const nd = nid ? UNITS[nid] : null;
      if (!nd || p.gold - nd.cost < floor) break;
      if (!this.evolveOwned(u.uid, nid, true)) break;
      steps++;
    }
    if (steps > 0) {
      sfx.evolve();
      if (this.cb.onHudDirty) this.cb.onHudDirty();
    } else {
      sfx.catchFail();
    }
    return steps;
  }

  // Batch evolve ALL identical units of a given typeId by 1 stage!
  evolveGroupByType(typeId, nextTypeId) {
    if (this.phase === 'battle') return 0;
    const p = this.human;
    const targets = p.owned.filter(u => u.typeId === typeId);
    let count = 0;
    for (const u of targets) {
      if (this.evolveOwned(u.uid, nextTypeId, true)) count++;
      else break;
    }
    if (count > 0) {
      sfx.evolve();
      const nd = UNITS[nextTypeId];
      this._broadcast(`✦ 批量进化：${count} 只精灵晋升为【${nd.name} Lv.${nd.lvl}】！`);
      if (this.cb.onHudDirty) this.cb.onHudDirty();
    } else {
      sfx.catchFail();
    }
    return count;
  }

  // Smart Mobile One-Tap Upgrade: strategy = 'weakest' (cheapest first) | 'carry' (highest level / legendary first)
  evolveAllAffordable(strategy = 'weakest') {
    if (this.phase === 'battle') return 0;
    const p = this.human;
    const floor = this.goldReserve;
    let upgraded = 0;
    let progressed = true;
    let guard = 0;
    while (progressed && guard < 80) {
      guard++;
      progressed = false;
      const candidates = p.owned
        .map(u => {
          const d = UNITS[u.typeId];
          const nid = d?.next?.[0];
          const nd = nid ? UNITS[nid] : null;
          if (!nd || p.gold - nd.cost < floor) return null;
          const carryScore = (d.legendary ? 10000 : 0) + d.lvl * 50 + d.dps;
          return { u, nid, cost: nd.cost, carryScore };
        })
        .filter(Boolean);
      if (candidates.length === 0) break;
      if (strategy === 'carry') {
        candidates.sort((a, b) => b.carryScore - a.carryScore);
      } else {
        candidates.sort((a, b) => a.cost - b.cost);
      }
      const best = candidates[0];
      if (this.evolveOwned(best.u.uid, best.nid, true)) {
        upgraded++;
        progressed = true;
      }
    }
    if (upgraded > 0) {
      sfx.evolve();
      const label = strategy === 'carry' ? '优先主C' : '均升最弱';
      this._broadcast(`✦ 【${label}】一键强化完成：连续进化 ${upgraded} 次！${floor > 0 ? `（已保留 ${floor}G 利息底线）` : ''}`);
      if (this.cb.onHudDirty) this.cb.onHudDirty();
    } else {
      sfx.catchFail();
      this._broadcast(floor > 0 ? `当前扣除 ${floor}G 利息底线后无足够金币升级` : '当前金币不足以进化任何精灵');
    }
    return upgraded;
  }

  // Mobile 1-Tap Tactical Auto-Formation:
  // Front row (closest to bottom enemy gateway): Self-destruct + High-HP Melee Tanks
  // Mid row: Auras + Melee/Mid Bruisers
  // Back row (closest to top defense fence): Ranged DPS + Glass-Cannon Carries
  autoArrangeFormation() {
    if (this.phase === 'battle') return;
    const p = this.human;
    if (p.owned.length === 0) return;
    const front = [];
    const mid = [];
    const back = [];
    for (const u of p.owned) {
      const d = UNITS[u.typeId];
      if (!d) continue;
      if (d.traits.includes('explode') || (d.range < 180 && (d.hp >= 1500 || d.armor >= 6 || d.traits.includes('regen') || d.traits.includes('revive')))) {
        front.push(u);
      } else if (d.range >= 240) {
        back.push(u);
      } else {
        mid.push(u);
      }
    }
    // Sort each tier by power so strongest anchors sit centrally
    const byPow = (a, b) => (UNITS[b.typeId].hp + UNITS[b.typeId].dps * 5) - (UNITS[a.typeId].hp + UNITS[a.typeId].dps * 5);
    front.sort(byPow);
    mid.sort(byPow);
    back.sort(byPow);

    const placeBand = (arr, yStart, yEnd) => {
      if (arr.length === 0) return;
      const perRow = Math.min(11, Math.max(5, Math.ceil(Math.sqrt(arr.length * 2.4))));
      const rows = Math.ceil(arr.length / perRow);
      const spanX = ZONES.battleRight - ZONES.battleLeft - 88;
      for (let i = 0; i < arr.length; i++) {
        const r = Math.floor(i / perRow);
        const c = i % perRow;
        const rowCount = Math.min(perRow, arr.length - r * perRow);
        const fracX = rowCount === 1 ? 0.5 : c / (rowCount - 1);
        const fracY = rows === 1 ? 0.5 : r / (rows - 1);
        arr[i].x = ZONES.battleLeft + 44 + fracX * spanX;
        arr[i].y = yStart + fracY * (yEnd - yStart);
      }
    };

    // Remember: enemies enter from BOTTOM (Hr ~ 610) and push UPWARD toward fence (380)!
    // So FRONT LINE is near bottom (515..565), MID is 458..502, BACK LINE is 408..448!
    placeBand(front, 518, 566);
    placeBand(mid, 462, 502);
    placeBand(back, 408, 446);

    sfx.click();
    for (const u of p.owned) {
      p.vfx.push({ kind: 'ring', x: u.x, y: u.y, r: 24, color: '#72efdd', life: 0.28, maxLife: 0.28, lineWidth: 1.5 });
    }
    this._broadcast(`⚔ 已自动整队：前排肉盾/自爆 ${front.length} · 中排辅助/战士 ${mid.length} · 后排远程 ${back.length}`);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  // Scout helper: top incoming attacking elements from Left Neighbor (or Survival next wave)
  getThreatSummary() {
    if (this.config.mode === 'survival') {
      const id = SURVIVAL_WAVES[Math.min(SURVIVAL_WAVES.length - 1, this.wave - 1)] || 'h02B';
      const d = UNITS[id];
      return d ? [{ el: d.def, count: 10 }] : [];
    }
    const leftP = this.players[this.getLeftNeighborIdx(0)];
    if (!leftP || leftP.idx === 0) return [];
    const counts = {};
    for (const u of leftP.owned) {
      const d = UNITS[u.typeId];
      if (!d) continue;
      counts[d.def] = (counts[d.def] || 0) + 1;
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([el, count]) => ({ el, count }));
  }

  _spawnSparks(p, x, y, color, count = 7) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 115;
      pushVfx(p, {
        kind: 'spark',
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        color,
        r: 2 + Math.random() * 2.5,
        life: 0.28 + Math.random() * 0.2,
        maxLife: 0.45,
      });
    }
  }

  sellOwned(unitUid, forBerry = false) {
    const p = this.human;
    const idx = p.owned.findIndex(o => o.uid === unitUid);
    if (idx < 0) return false;
    const u = p.owned[idx];
    const def = UNITS[u.typeId];
    p.owned.splice(idx, 1);
    if (forBerry) {
      const gain = Math.max(5, Math.floor(u.invested * 0.5));
      p.berry += gain;
      this._addFloat(p, u.x, u.y - 14, `+${gain} 树果`, '#7ef2a6', true);
    } else {
      const gain = Math.max(8, Math.floor(u.invested * 0.85));
      p.gold += gain;
      this._addFloat(p, u.x, u.y - 14, `+${gain} 金币`, '#f2cf7c', true);
    }
    // Note: in WC3 Pokemon Defense, selling legendary does NOT refund master ball unless desired, keep faithful or allow? Wait: in WC3 FOOD_USED drops back to 0 when unit is removed! So player CAN catch a new legendary!
    if (def.legendary) {
      p.hasLegendary = p.owned.some(o => UNITS[o.typeId]?.legendary);
    }
    sfx.sell();
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  hireHarvester() {
    const p = this.human;
    if (p.harvesters >= 6 || p.gold < 500) {
      sfx.catchFail();
      return false;
    }
    p.gold -= 500;
    p.harvesters++;
    sfx.catchOk();
    this._addFloat(p, 900, 140 + (p.harvesters - 1) * 70, '采果工就位!', '#8ff5bd', true);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  upgradeBerryTech(elKey, techKey) {
    const p = this.human;
    const tDef = BERRY_TECH_TYPES.find(t => t.key === techKey);
    if (!tDef || !p.tech[elKey]) return false;
    const curLvl = p.tech[elKey][techKey];
    if (curLvl >= tDef.maxLvl) return false;
    const cost = tDef.baseCost + curLvl * tDef.stepCost;
    if (p.berry < cost) {
      sfx.catchFail();
      return false;
    }
    p.berry -= cost;
    p.tech[elKey][techKey] = curLvl + 1;
    // Update owned units HP immediately
    for (const u of p.owned) {
      const d = UNITS[u.typeId];
      u.maxHp = this._calcMaxHp(p, d);
      u.hp = u.maxHp;
    }
    sfx.evolve();
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  // Check if player owns a Pokémon matching Trade Recipe (exact species name match!)
  findTradeMatch(p, giveEn) {
    return p.owned.find(u => UNITS[u.typeId]?.en.toLowerCase() === giveEn.toLowerCase()) || null;
  }

  executeTrade(slotIdx) {
    if (!this.config.trade) return false;
    const offer = this.tradeOffers[slotIdx];
    if (!offer) return false;
    const p = this.human;
    const match = this.findTradeMatch(p, offer.give);
    if (!match) {
      sfx.catchFail();
      return false;
    }
    const targetDef = UNITS[offer.getId];
    if (!targetDef) return false;
    match.typeId = offer.getId;
    match.invested = Math.max(match.invested, targetDef.cost);
    match.maxHp = this._calcMaxHp(p, targetDef);
    match.hp = match.maxHp;
    this.totalTrades++;
    sfx.evolve();
    pushVfx(p, { kind: 'ring', x: match.x, y: match.y, r: 58, color: '#e0aaff', life: 0.6, maxLife: 0.6 });
    this._addFloat(p, match.x, match.y - 22, `交易获得 ${targetDef.name}!`, '#ffe082', true);
    this._broadcast(`⇄ 交易成功！你用【${offer.giveZh}】换得了【${targetDef.name} Lv.${targetDef.lvl}】！`);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  claimPokeballByHuman() {
    if (!this.pokeball || !this.pokeball.active) return false;
    this.pokeball.active = false;
    this.pokeballsFound++;
    sfx.pokeball();

    const p = this.human;
    // Exact w3x YN reward roll: Bellsprout(6%), Koffing(6%), MewTwo(4%), Random wild(~45%), or 1..10*Q Gold!
    const r = randInt(1, 100);
    let rewardUnitId = null;
    if (r <= 4) rewardUnitId = POKEBALL_EXCLUSIVES[2];       // MewTwo!
    else if (r <= 10) rewardUnitId = POKEBALL_EXCLUSIVES[0]; // Bellsprout
    else if (r <= 16) rewardUnitId = POKEBALL_EXCLUSIVES[1]; // Koffing
    else if (r <= 62) {
      const el = ELEMENT_CYCLE[randInt(0, 6)];
      rewardUnitId = pickWeighted(WILD_POOLS[el]);
    }

    if (rewardUnitId && UNITS[rewardUnitId]) {
      const def = UNITS[rewardUnitId];
      if (this.phase === 'battle') {
        p.pendingPokeballUnits.push(rewardUnitId);
        this._broadcast(`🎯 你抢先捕获了隐藏精灵球！开出【${def.name}】（本波结束后自动入列）！`);
      } else {
        const u = this._addOwnedUnit(p, rewardUnitId, def.catchCost);
        this._addFloat(p, u.x, u.y - 20, `精灵球开出 ${def.name}!`, '#ffd98a', true);
        this._broadcast(`🎯 你抢先捕获了隐藏精灵球！直接获得【${def.name}】！`);
      }
    } else {
      const goldGain = Math.max(50, randInt(1, 10 * this.wave) + 150);
      p.gold += goldGain;
      this._broadcast(`🎯 你抢先捕获了隐藏精灵球！获得 ${goldGain} 额外金币！`);
    }
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  skipPrep() {
    if (this.phase === 'prep') {
      this.timer = 0.05;
    }
  }

  // ==================== STAT CALCULATIONS ====================

  _calcMaxHp(p, def) {
    const bonus = (p.tech[def.def]?.hp || 0) * 0.05;
    return Math.round(def.hp * (1 + bonus));
  }

  _calcArmor(p, def) {
    return def.armor + (p.tech[def.def]?.armor || 0) * 2;
  }

  _calcMoveSpeed(p, def) {
    // Scale WC3 speed (200..400) smoothly into logical canvas px/s (48..110)
    const raw = def.speed + (p.tech[def.atk]?.mspd || 0) * 40;
    return Math.max(30, Math.min(130, raw * 0.25));
  }

  _calcAttackRange(def) {
    // Scale WC3 range (100 melee .. 600 ranged) into logical canvas px (34 .. 190)
    return Math.max(32, Math.min(205, def.range * 0.32));
  }

  _calcAttackCooldown(p, def, auraBonus) {
    const techBonus = (p.tech[def.atk]?.aspd || 0) * 0.05;
    return Math.max(0.22, def.cd / (1 + techBonus + auraBonus));
  }

  // ==================== MAIN SIMULATION TICK ====================

  update(rawDt) {
    if (this.phase === 'gameover') return;
    const dt = Math.min(0.06, rawDt) * this.speedMult;

    // 1. Ambient wild wandering & Berry Harvesters for all alive players
    for (const p of this.players) {
      if (p.dead) continue;

      // Harvesters generate berries every 3s
      if (p.harvesters > 0) {
        p.harvesterTick += dt;
        if (p.harvesterTick >= 3.0) {
          p.harvesterTick -= 3.0;
          p.berry += p.harvesters * 35;
          if (p.isHuman && this.cb.onHudDirty) this.cb.onHudDirty();
        }
      }

      // Gentle wild roaming inside qo with soft separation so 25+ wilds stay crisp and easy to tap!
      for (const w of p.wilds) {
        w.wanderTimer -= dt;
        if (w.wanderTimer <= 0) {
          w.wanderTimer = rand(1.6, 4.0);
          const ang = Math.random() * Math.PI * 2;
          const spd = Math.random() < 0.5 ? 0 : rand(8, 18);
          w.vx = Math.cos(ang) * spd;
          w.vy = Math.sin(ang) * spd;
        }
        let svx = w.vx, svy = w.vy;
        for (const o of p.wilds) {
          if (o === w) continue;
          const dx = w.x - o.x, dy = w.y - o.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.1 && d < 48) {
            svx += (dx / d) * 30;
            svy += (dy / d) * 30;
          }
        }
        // Soft repulsion from the 2 Finder stone pedestals
        for (const t of ZONES.totems) {
          const dx = w.x - t.x, dy = w.y - t.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.1 && d < 52) {
            svx += (dx / d) * 40;
            svy += (dy / d) * 40;
          }
        }
        w.x = Math.max(ZONES.wallLeft + 28, Math.min(ZONES.wallRight - 28, w.x + svx * dt));
        w.y = Math.max(ZONES.wildTop + 22, Math.min(ZONES.wildBottom - 16, w.y + svy * dt));
      }

      // Update VFX & Floating Texts (delegated to vfx.js physics)
      stepVfxList(p.vfx, dt);
      for (let i = p.floatTexts.length - 1; i >= 0; i--) {
        const ft = p.floatTexts[i];
        ft.y -= 24 * dt;
        ft.life -= dt;
        if (ft.life <= 0) p.floatTexts.splice(i, 1);
      }
    }

    // 2. Pokeball Hunt AI competition timer
    if (this.config.hunt && this.pokeball && this.pokeball.active) {
      this.aiPokeballTimer -= dt;
      if (this.aiPokeballTimer <= 0) {
        const aliveAIs = this.players.filter(p => !p.isHuman && !p.dead);
        if (aliveAIs.length > 0) {
          const winner = aliveAIs[randInt(0, aliveAIs.length - 1)];
          this.pokeball.active = false;
          winner.gold += 150 + this.wave * 10;
          this._broadcast(`⚡ 【${winner.name}】抢先找到了本回合隐藏精灵球！`);
          if (this.cb.onHudDirty) this.cb.onHudDirty();
        }
      }
    }

    // 3. Phase Timer & Combat
    this.timer -= dt;
    if (this.phase === 'prep') {
      if (this.timer <= 0) {
        this._startWaveBattle();
      }
    } else if (this.phase === 'battle') {
      this._updateCombat(dt);
      // Wave ends when all enemies across all lanes are gone OR 120s wave cap expires
      const anyEnemiesLeft = this.players.some(p => !p.dead && p.enemies.length > 0);
      if (!anyEnemiesLeft || this.timer <= 0) {
        this._endWaveBattle();
      }
    }
  }

  // ==================== WAVE START / CLONE BATTLE / WAVE END ====================

  _startWaveBattle() {
    this.phase = 'battle';
    this.timer = 120; // exact cx = 120s max battle time
    sfx.waveHorn();

    // Auto-Trade (-ta) check for human right before battle starts if enabled
    if (this.config.trade && this.autoTrade) {
      for (let s = 0; s < this.tradeOffers.length; s++) {
        if (this.findTradeMatch(this.human, this.tradeOffers[s].give)) {
          this.executeTrade(s);
        }
      }
    }

    // Spawn battle clones for every alive player
    for (const p of this.players) {
      if (p.dead) continue;
      p.clones = p.owned.map(u => this._makeBattleActor(p, u, 'ally'));
      p.enemies = [];
      p.projectiles = [];
    }

    if (this.config.mode === 'survival') {
      // Survival Mode: spawn dense packs of real w3x wave enemies in every alive player's lane!
      const waveIdx = Math.min(SURVIVAL_WAVES.length - 1, this.wave - 1);
      const baseTypeId = SURVIVAL_WAVES[waveIdx] || 'h02B';
      const baseDef = UNITS[baseTypeId] || UNITS.h02B;
      const packCount = Math.min(34, 8 + Math.floor(this.wave * 1.4));
      const scaleMult = 1 + (this.wave - 1) * 0.32;
      for (const p of this.players) {
        if (p.dead) continue;
        for (let k = 0; k < packCount; k++) {
          const fakeSrc = {
            typeId: baseTypeId,
            x: rand(ZONES.wallLeft + 34, ZONES.wallRight - 34),
            y: rand(ZONES.enemySpawnTop, ZONES.enemySpawnBottom),
          };
          const enemy = this._makeBattleActor(p, fakeSrc, 'enemy');
          enemy.maxHp = Math.round(baseDef.hp * scaleMult);
          enemy.hp = enemy.maxHp;
          enemy.dmg = Math.round(baseDef.dmg * (1 + (this.wave - 1) * 0.22));
          p.enemies.push(enemy);
        }
      }
      this._broadcast(`⚔ 第 ${this.wave} 波来袭！【${baseDef.name}】大军 ×${packCount} 正从下方进攻！`);
    } else {
      // DUEL / FAST DUEL MODE: Left neighbor's FULL cloned army attacks you! Your FULL army attacks Right neighbor!
      for (const p of this.players) {
        if (p.dead) continue;
        const leftIdx = this.getLeftNeighborIdx(p.idx);
        const attacker = this.players[leftIdx];
        if (attacker.idx === p.idx) continue;
        for (const src of attacker.owned) {
          // Mirror X/Y nicely into bottom Hr spawn zone preserving relative formation!
          const relY = (src.y - ZONES.battleTop) / (ZONES.battleBottom - ZONES.battleTop);
          const spawnY = ZONES.enemySpawnTop + Math.max(0, Math.min(1, 1 - relY)) * (ZONES.enemySpawnBottom - ZONES.enemySpawnTop);
          const enemy = this._makeBattleActor(attacker, { typeId: src.typeId, x: src.x, y: spawnY }, 'enemy');
          p.enemies.push(enemy);
        }
      }
      const leftP = this.players[this.getLeftNeighborIdx(0)];
      this._broadcast(`⚔ 第 ${this.wave} 波开战！【${leftP.name}】的 ${this.human.enemies.length} 只克隆军团正在进攻你！`);
    }

    if (this.cb.onPhaseChange) this.cb.onPhaseChange('battle');
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  _makeBattleActor(ownerPlayer, src, side) {
    const def = UNITS[src.typeId];
    const maxHp = this._calcMaxHp(ownerPlayer, def);
    return {
      uid: uid(),
      typeId: src.typeId,
      ownerIdx: ownerPlayer.idx,
      side,
      x: src.x,
      y: src.y,
      hp: maxHp,
      maxHp,
      dmg: def.dmg,
      armor: this._calcArmor(ownerPlayer, def),
      range: this._calcAttackRange(def),
      speed: this._calcMoveSpeed(ownerPlayer, def),
      atkTimer: rand(0.05, 0.35),
      energy: randInt(0, 35),
      maxEnergy: 100,
      school: resolveVisualSchool(def),
      stunTimer: 0,
      slowTimer: 0,
      burnTimer: 0,
      shockTimer: 0,
      hitFlash: 0,
      lungeX: 0,
      lungeY: 0,
      knockX: 0,
      knockY: 0,
      walkPhase: Math.random() * 6,
      isMoving: false,
      facing: side === 'enemy' ? -1 : 1,
      castAnim: 0,
      revived: false,
      animSeed: Math.random() * 10,
      traits: def.traits,
    };
  }

  _updateCombat(dt) {
    for (const p of this.players) {
      if (p.dead) continue;

      // Update projectiles in this lane
      for (let i = p.projectiles.length - 1; i >= 0; i--) {
        const pr = p.projectiles[i];
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.life -= dt;
        // Fire / Ice projectile trail crumbs!
        if (pr.school === 'fire' && Math.random() < 0.35) {
          pushVfx(p, { kind: 'flame_puff', x: pr.x, y: pr.y, vx: 0, vy: -18, r: 4, life: 0.2, maxLife: 0.2 });
        } else if (pr.school === 'ice' && Math.random() < 0.35) {
          pushVfx(p, { kind: 'ice_shard', x: pr.x, y: pr.y, vx: (Math.random() - 0.5) * 20, vy: 10, rot: Math.random() * 3, r: 3.5, life: 0.22, maxLife: 0.22 });
        }
        const target = pr.target;
        const hit = target && target.hp > 0 && Math.hypot(pr.x - target.x, pr.y - target.y) <= 18;
        if (hit || pr.life <= 0) {
          if (target && target.hp > 0) {
            this._applyHit(p, pr.attacker, target, pr.aoe, pr.isUlt);
          }
          p.projectiles.splice(i, 1);
        }
      }

      // Compute aura bonuses per side
      this._stepArmy(p, p.clones, p.enemies, dt, 'ally');
      this._stepArmy(p, p.enemies, p.clones, dt, 'enemy');

      // Remove dead units (triggering Self-Destruct & Revive!)
      this._cleanupDead(p, p.clones, p.enemies);
      this._cleanupDead(p, p.enemies, p.clones);
    }
  }

  _stepArmy(lanePlayer, myArmy, foes, dt, side) {
    for (const u of myArmy) {
      if (u.hp <= 0) continue;
      if (u.hitFlash > 0) u.hitFlash -= dt;
      if (u.castAnim > 0) u.castAnim = Math.max(0, u.castAnim - dt);
      u.lungeX *= Math.pow(0.001, dt);
      u.lungeY *= Math.pow(0.001, dt);
      u.knockX *= Math.pow(0.001, dt);
      u.knockY *= Math.pow(0.001, dt);
      u.isMoving = false;
      if (u.slowTimer > 0) u.slowTimer -= dt;
      if (u.shockTimer > 0) u.shockTimer -= dt;
      if (u.burnTimer > 0) {
        u.burnTimer -= dt;
        u.hp -= Math.max(1, u.maxHp * 0.018 * dt);
      }
      if (u.stunTimer > 0) {
        u.stunTimer -= dt;
        continue;
      }

      const def = UNITS[u.typeId];
      // Passive Regen trait
      if (u.traits.includes('regen') && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.035 * dt);
      }

      // Nearby friendly aura_atk boost
      let auraAtk = 0;
      for (const ally of myArmy) {
        if (ally !== u && ally.hp > 0 && ally.traits.includes('aura_atk') && Math.hypot(ally.x - u.x, ally.y - u.y) < 110) {
          auraAtk = Math.max(auraAtk, 0.28);
        }
      }

      // Find nearest living foe
      let nearest = null;
      let bestDist = Infinity;
      for (const f of foes) {
        if (f.hp <= 0) continue;
        const d = Math.hypot(f.x - u.x, f.y - u.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = f;
        }
      }

      const effSpeed = u.speed * (u.slowTimer > 0 ? 0.55 : 1);

      if (nearest && bestDist <= u.range) {
        if (Math.abs(nearest.x - u.x) > 4) u.facing = nearest.x >= u.x ? 1 : -1;
        u.atkTimer -= dt;
        if (u.atkTimer <= 0) {
          const ownerP = this.players[u.ownerIdx];
          u.atkTimer = this._calcAttackCooldown(ownerP, def, auraAtk) * (u.slowTimer > 0 ? 1.45 : 1);
          const dx = nearest.x - u.x;
          const dy = nearest.y - u.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const nx = dx / dist, ny = dy / dist;
          const school = u.school || 'normal';
          const style = SCHOOL_STYLE[school] || SCHOOL_STYLE.normal;

          // Charge Ultimate Energy!
          u.energy = Math.min(u.maxEnergy, (u.energy || 0) + (def.legendary ? 28 : 22));
          const triggerUlt = u.energy >= u.maxEnergy;

          if (triggerUlt) {
            u.energy = 0;
            this._castElementalUltimate(lanePlayer, u, nearest, foes, school, style, def);
          } else if (u.range >= 65) {
            // Signature Ranged Elemental Attack!
            u.castAnim = 0.22;
            u.lungeX = nx * 7;
            u.lungeY = ny * 7;
            if (school === 'lightning') {
              // Forked chain lightning bolt directly to target + visual jump to 1 nearby foe!
              pushVfx(lanePlayer, {
                kind: 'lightning', x: u.x, y: u.y - 12, x2: nearest.x, y2: nearest.y - 8,
                color: '#ffe14d', life: 0.22, maxLife: 0.22,
              });
              this._applyHit(lanePlayer, u, nearest, u.traits.includes('aoe'), false);
              // Chain jump if high level or AOE
              if (def.lvl >= 25 || u.traits.includes('aoe')) {
                const chainTarget = foes.find(f => f !== nearest && f.hp > 0 && Math.hypot(f.x - nearest.x, f.y - nearest.y) < 95);
                if (chainTarget) {
                  pushVfx(lanePlayer, {
                    kind: 'lightning', x: nearest.x, y: nearest.y - 8, x2: chainTarget.x, y2: chainTarget.y - 8,
                    color: '#93c5fd', life: 0.2, maxLife: 0.2,
                  });
                  this._applyHit(lanePlayer, u, chainTarget, false, false, 0.55);
                }
              }
            } else if (school === 'water' && (def.lvl >= 16 || def.legendary)) {
              pushVfx(lanePlayer, {
                kind: 'beam', x: u.x, y: u.y - 10, x2: nearest.x, y2: nearest.y - 8,
                color: '#38bdf8', life: 0.22, maxLife: 0.22,
              });
              this._applyHit(lanePlayer, u, nearest, u.traits.includes('aoe'), false);
            } else if ((school === 'fire' || school === 'dragon') && dist < 108) {
              // Short/mid-range Flame / Dragon Breath cone right from Wave 1!
              pushVfx(lanePlayer, {
                kind: 'flame_cone', x: u.x, y: u.y - 8, x2: nearest.x, y2: nearest.y - 6,
                color: style.main, life: 0.28, maxLife: 0.28,
              });
              this._applyHit(lanePlayer, u, nearest, true, false);
            } else {
              const spd = school === 'ice' ? 430 : 385;
              lanePlayer.projectiles.push({
                x: u.x + nx * 14, y: u.y - 8 + ny * 10,
                vx: nx * spd, vy: ny * spd,
                life: dist / spd + 0.14,
                color: style.main,
                school,
                radius: def.legendary ? 6.8 : 4.8,
                attacker: u,
                target: nearest,
                aoe: u.traits.includes('aoe'),
                isUlt: false,
              });
            }
          } else {
            // Kinetic Melee Elemental Strike!
            u.lungeX = nx * 16;
            u.lungeY = ny * 14;
            u.castAnim = 0.18;
            if (school === 'psychic' || school === 'poison') {
              pushVfx(lanePlayer, {
                kind: 'shadow_claw', x: nearest.x, y: nearest.y - 8,
                angle: Math.atan2(dy, dx), color: style.main, life: 0.22, maxLife: 0.22,
              });
            } else {
              pushVfx(lanePlayer, {
                kind: 'slash',
                x: (u.x + nearest.x) * 0.5,
                y: (u.y + nearest.y) * 0.5 - 8,
                angle: Math.atan2(dy, dx),
                r: def.legendary ? 34 : 24,
                color: style.main,
                life: 0.22, maxLife: 0.22,
              });
              if (school === 'fire' || school === 'dragon') {
                pushVfx(lanePlayer, {
                  kind: 'flame_cone', x: u.x, y: u.y - 8, x2: nearest.x, y2: nearest.y - 6,
                  color: style.main, life: 0.22, maxLife: 0.22,
                });
              }
            }
            this._applyHit(lanePlayer, u, nearest, u.traits.includes('aoe'), false);
          }
        }
      } else if (nearest) {
        // Move toward nearest foe with energetic walk cycle + soft separation!
        const dx = nearest.x - u.x;
        const dy = nearest.y - u.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        if (Math.abs(dx) > 4) u.facing = dx >= 0 ? 1 : -1;
        u.isMoving = true;
        u.walkPhase += dt * (effSpeed * 0.18);
        let vx = (dx / dist) * effSpeed;
        let vy = (dy / dist) * effSpeed;
        // Soft separation from overlapping teammates so big armies fan out cleanly
        for (const other of myArmy) {
          if (other === u || other.hp <= 0) continue;
          const sx = u.x - other.x;
          const sy = u.y - other.y;
          const sd = Math.hypot(sx, sy);
          if (sd > 0.1 && sd < 42) {
            vx += (sx / sd) * 58;
            vy += (sy / sd) * 58;
          }
        }
        u.x = Math.max(ZONES.battleLeft + 24, Math.min(ZONES.battleRight - 24, u.x + vx * dt));
        u.y = Math.max(ZONES.battleTop + 8, Math.min(ZONES.battleBottom - 10, u.y + vy * dt));
      } else if (side === 'enemy') {
        // No defender left! Enemy surges straight upward to the crimson Leak Line (Pr)!
        u.y -= effSpeed * 1.15 * dt;
        if (u.y <= ZONES.battleTop + 8) {
          // LEAKED! -1 Life!
          u.hp = -9999;
          u.leaked = true;
          lanePlayer.lives = Math.max(0, lanePlayer.lives - 1);
          if (lanePlayer.isHuman) {
            sfx.leak();
            this._addFloat(lanePlayer, u.x, ZONES.fenceY + 8, '漏怪 -1命!', '#ff4d4d', true);
          }
          if (this.cb.onHudDirty) this.cb.onHudDirty();
        }
      }
    }
  }

  // Signature Elemental Ultimate Spell (fires at 100% energy bar!)
  _castElementalUltimate(lanePlayer, u, target, foes, school, style, def) {
    u.castAnim = 0.34;
    const dx = target.x - u.x, dy = target.y - u.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    u.lungeX = (dx / dist) * 14;
    u.lungeY = (dy / dist) * 14;

    if (lanePlayer.isHuman) {
      sfx.elementHit(school, true);
      if ((u.side === 'ally' || def.legendary) && lanePlayer.floatTexts.length < 24) {
        this._addFloat(lanePlayer, u.x, u.y - 28, style.ultName, style.hi, true);
      }
      if (def.legendary && this.cb.onShake) this.cb.onShake(6);
    }

    // Cast visual spectacle per elemental school!
    if (school === 'fire' || school === 'dragon') {
      pushVfx(lanePlayer, { kind: 'flame_cone', x: u.x, y: u.y - 10, x2: target.x, y2: target.y - 4, color: style.main, life: 0.38, maxLife: 0.38 });
      spawnElementalImpact(lanePlayer, target.x, target.y, school, 1.55);
    } else if (school === 'ice') {
      pushVfx(lanePlayer, { kind: 'blizzard', x: target.x, y: target.y, r: 78, life: 0.65, maxLife: 0.65 });
      spawnElementalImpact(lanePlayer, target.x, target.y, 'ice', 1.65);
    } else if (school === 'lightning') {
      // Sky Thunder Pillar + Chain to 3 targets!
      pushVfx(lanePlayer, { kind: 'lightning', x: target.x + (Math.random() - 0.5) * 14, y: target.y - 165, x2: target.x, y2: target.y, color: '#ffe14d', thick: true, life: 0.3, maxLife: 0.3 });
      pushVfx(lanePlayer, { kind: 'pillar', x: target.x, y: target.y, color: '#ffe14d', width: 30, life: 0.3, maxLife: 0.3 });
      spawnElementalImpact(lanePlayer, target.x, target.y, 'lightning', 1.5);
    } else if (school === 'water') {
      pushVfx(lanePlayer, { kind: 'beam', x: u.x, y: u.y - 10, x2: target.x, y2: target.y - 6, color: '#38bdf8', thick: true, life: 0.34, maxLife: 0.34 });
      spawnElementalImpact(lanePlayer, target.x, target.y, 'water', 1.5);
    } else if (school === 'psychic') {
      pushVfx(lanePlayer, { kind: 'beam', x: u.x, y: u.y - 10, x2: target.x, y2: target.y - 6, color: '#d946ef', thick: true, life: 0.3, maxLife: 0.3 });
      spawnElementalImpact(lanePlayer, target.x, target.y, 'psychic', 1.55);
    } else if (school === 'fighter') {
      spawnElementalImpact(lanePlayer, target.x, target.y, 'fighter', 1.65);
    } else if (school === 'grass' || school === 'poison') {
      spawnElementalImpact(lanePlayer, target.x, target.y, school, 1.55);
      // Grass ult heals caster slightly!
      if (school === 'grass') {
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.14));
        pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 36, color: '#4ade80', life: 0.35, maxLife: 0.35, lineWidth: 2.5 });
      }
    } else {
      pushVfx(lanePlayer, { kind: 'slash', x: target.x, y: target.y - 6, angle: Math.atan2(dy, dx), r: 38, color: '#ffffff', life: 0.25, maxLife: 0.25 });
      pushVfx(lanePlayer, { kind: 'slash', x: target.x, y: target.y - 6, angle: Math.atan2(dy, dx) + Math.PI * 0.85, r: 38, color: '#cbd5e1', life: 0.25, maxLife: 0.25 });
    }

    // Main target heavy ultimate strike (1.75x) + AOE cleave around target!
    this._applyHit(lanePlayer, u, target, true, true, 1.75);
    const radius = school === 'ice' || school === 'fire' || school === 'lightning' ? 88 : 72;
    let extraHits = 0;
    for (const f of foes) {
      if (f === target || f.hp <= 0) continue;
      if (Math.hypot(f.x - target.x, f.y - target.y) <= radius && extraHits < 4) {
        extraHits++;
        if (school === 'lightning') {
          pushVfx(lanePlayer, { kind: 'lightning', x: target.x, y: target.y - 8, x2: f.x, y2: f.y - 8, color: '#ffe14d', life: 0.24, maxLife: 0.24 });
        }
        this._applyHit(lanePlayer, u, f, false, true, 0.95);
      }
    }
  }

  _applyHit(lanePlayer, attacker, target, isAoe, isUlt = false, powerMult = 1.0) {
    if (!attacker || !target || target.hp <= 0) return;
    const aDef = UNITS[attacker.typeId];
    const tDef = UNITS[target.typeId];
    if (!aDef || !tDef) return;
    const school = attacker.school || 'normal';

    if (target.traits.includes('evade') && !isUlt && Math.random() < 0.25) {
      if (lanePlayer.isHuman) this._addFloat(lanePlayer, target.x, target.y - 12, '闪避', '#c77dff', false);
      return;
    }

    const mult = getTypeMultiplier(aDef.atk, tDef.def);
    let armor = target.armor;
    const foeArmy = target.side === 'ally' ? lanePlayer.enemies : lanePlayer.clones;
    if (foeArmy.some(f => f.hp > 0 && f.traits.includes('aura_def') && Math.hypot(f.x - target.x, f.y - target.y) < 110)) {
      armor = Math.max(-5, armor - 2);
    }
    const armorMult = armor >= 0
      ? 1 - (0.06 * armor) / (1 + 0.06 * armor)
      : 2 - Math.pow(0.94, -armor);

    const isCrit = attacker.traits.includes('crit') && Math.random() < 0.22;
    const dmg = Math.max(1, Math.round(attacker.dmg * powerMult * mult * armorMult * (isCrit ? 2.0 : 1.0)));

    target.hp -= dmg;
    target.hitFlash = 0.11;
    target.energy = Math.min(target.maxEnergy, (target.energy || 0) + 8);

    // Physical impact knockback jolt
    const kdx = target.x - attacker.x;
    const kdy = target.y - attacker.y;
    const kd = Math.max(1, Math.hypot(kdx, kdy));
    target.knockX = (kdx / kd) * (isUlt || isCrit || mult >= 2 ? 10 : 4.5);
    target.knockY = (kdy / kd) * (isUlt || isCrit || mult >= 2 ? 8 : 3.5);

    // SIGNATURE ELEMENTAL STATUS EFFECTS & VISUAL IMPACTS!
    if (school === 'ice') {
      target.slowTimer = Math.max(target.slowTimer, isUlt ? 3.2 : 2.0);
    } else if (school === 'fire' || school === 'dragon') {
      target.burnTimer = Math.max(target.burnTimer, isUlt ? 2.8 : 1.8);
    } else if (school === 'lightning') {
      target.shockTimer = Math.max(target.shockTimer, isUlt ? 1.5 : 0.7);
      if (isUlt && Math.random() < 0.4) target.stunTimer = Math.max(target.stunTimer, 0.7);
    } else if (school === 'fighter' && isUlt) {
      target.stunTimer = Math.max(target.stunTimer, 0.8);
    }

    if (!isUlt) {
      spawnElementalImpact(lanePlayer, target.x, target.y - 6, school, isCrit || mult >= 2 ? 1.15 : 0.82);
      if (lanePlayer.isHuman) sfx.elementHit(school, false);
    }

    // Lifesteal / Stun / Slow traits
    if (attacker.traits.includes('regen') && attacker.hp > 0) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(dmg * 0.25));
    }
    if (attacker.traits.includes('stun') && Math.random() < 0.16) target.stunTimer = Math.max(target.stunTimer, 0.9);
    if (attacker.traits.includes('slow')) target.slowTimer = Math.max(target.slowTimer, 2.4);

    if (lanePlayer.floatTexts.length < 30) {
      if (mult >= 2.0 && (isUlt || Math.random() < 0.55)) {
        this._addFloat(lanePlayer, target.x, target.y - 16, `克制 -${dmg}!`, '#ffd98a', true);
      } else if (isCrit) {
        this._addFloat(lanePlayer, target.x, target.y - 16, `暴击 -${dmg}`, '#ff9f1c', true);
      } else if (isUlt || Math.random() < 0.32) {
        this._addFloat(lanePlayer, target.x, target.y - 10, `-${dmg}`, target.side === 'enemy' ? '#f5f8fc' : '#ff8c8c', isUlt);
      }
    }

    // AOE Splash
    if (isAoe && !isUlt) {
      const targetArmy = target.side === 'ally' ? lanePlayer.clones : lanePlayer.enemies;
      for (const other of targetArmy) {
        if (other !== target && other.hp > 0 && Math.hypot(other.x - target.x, other.y - target.y) <= 62) {
          other.hp -= Math.round(dmg * 0.48);
          other.hitFlash = 0.08;
          if (school === 'ice') other.slowTimer = Math.max(other.slowTimer, 1.5);
          if (school === 'fire') other.burnTimer = Math.max(other.burnTimer, 1.4);
        }
      }
    }
  }

  _cleanupDead(lanePlayer, myArmy, foes) {
    for (let i = myArmy.length - 1; i >= 0; i--) {
      const u = myArmy[i];
      if (u.hp > 0) continue;
      if (!u.leaked) {
        // Revive trait (e.g., Venusaur / Blissey / etc.)
        if (u.traits.includes('revive') && !u.revived) {
          u.revived = true;
          u.hp = Math.round(u.maxHp * 0.65);
          pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 34, color: '#7ef2a6', life: 0.4, maxLife: 0.4 });
          this._addFloat(lanePlayer, u.x, u.y - 16, '重生!', '#7ef2a6', true);
          continue;
        }
        // Self-Destruct explosion on death! (Golem / Electrode / Claydol signature strategy!)
        if (u.traits.includes('explode')) {
          const blastDmg = Math.round(u.maxHp * 0.42 + u.dmg * 4);
          pushVfx(lanePlayer, { kind: 'scorch', x: u.x, y: u.y + 8, r: 72, color: '#ff551a', life: 2.0, maxLife: 2.0 });
          pushVfx(lanePlayer, { kind: 'ground_crack', x: u.x, y: u.y + 8, r: 66, seed: Math.random() * 10, life: 1.8, maxLife: 1.8 });
          pushVfx(lanePlayer, { kind: 'fire_burst', x: u.x, y: u.y, r: 96, life: 0.48, maxLife: 0.48 });
          pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 108, color: '#ff6b35', life: 0.5, maxLife: 0.5, lineWidth: 5 });
          pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 68, color: '#ffe066', life: 0.36, maxLife: 0.36, lineWidth: 3 });
          this._spawnSparks(lanePlayer, u.x, u.y, '#ff8833', 14);
          if (lanePlayer.isHuman) {
            sfx.boom();
            if (this.cb.onShake) this.cb.onShake(10);
            this._addFloat(lanePlayer, u.x, u.y - 22, `💥 自爆 -${blastDmg}`, '#ff7847', true);
          }
          for (const f of foes) {
            if (f.hp > 0 && Math.hypot(f.x - u.x, f.y - u.y) <= 102) {
              f.hp -= blastDmg;
              f.hitFlash = 0.16;
            }
          }
        } else if (u.slowTimer > 0) {
          // Shattering Frozen Ice Death Burst!
          spawnElementalImpact(lanePlayer, u.x, u.y - 6, 'ice', 1.25);
        } else if (u.burnTimer > 0) {
          // Fiery Cinder Death Burst!
          spawnElementalImpact(lanePlayer, u.x, u.y - 6, 'fire', 1.15);
        } else if (lanePlayer.vfx.length < 95) {
          const dEl = ELEMENTS[UNITS[u.typeId]?.def] || ELEMENTS.normal;
          pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 28, color: dEl.color, life: 0.28, maxLife: 0.28, lineWidth: 2 });
          this._spawnSparks(lanePlayer, u.x, u.y - 6, dEl.color, 5);
        }
      }
      myArmy.splice(i, 1);
    }
  }

  _endWaveBattle() {
    // 1. Check player eliminations & revive originals
    for (const p of this.players) {
      if (p.dead) continue;
      p.clones = [];
      p.enemies = [];
      p.projectiles = [];

      if (p.lives <= 0) {
        p.dead = true;
        p.owned = [];
        p.wilds = [];
        this._broadcast(`☠ 【${p.name}】生命归零，惨遭淘汰！(DEAD)`);
        continue;
      }

      // Revive all original units to 100% HP
      for (const u of p.owned) {
        u.hp = u.maxHp;
      }

      // Deliver pending Pokeball Hunt rewards
      while (p.pendingPokeballUnits.length > 0) {
        const rid = p.pendingPokeballUnits.shift();
        this._addOwnedUnit(p, rid, UNITS[rid]?.catchCost || 10);
      }

      // Wave Income + Interest (exact X6 & R6 formulas from scripts_war3map.j!)
      const underCap = this.wave <= this.incomeCapWave;
      let waveIncome = 0;
      if (underCap) {
        waveIncome = this.config.income * this.wave;
        p.gold += waveIncome;
      }
      const interest = Math.floor((p.gold * this.interestPct) / 100);
      p.gold += interest;
      if (p.isHuman) this.totalInterestEarned += interest;

      // Spawn +3 new wild Pokemon per Finder weights!
      this._spawnWildsForPlayer(p, 3);
    }

    // 2. Check Victory / Defeat
    const alivePlayers = this.players.filter(p => !p.dead);
    if (this.human.dead) {
      this.phase = 'gameover';
      if (this.cb.onGameOver) this.cb.onGameOver(false, alivePlayers.length + 1);
      return;
    }
    if (this.config.mode !== 'survival' && alivePlayers.length <= 1) {
      this.phase = 'gameover';
      if (this.cb.onGameOver) this.cb.onGameOver(true, 1);
      return;
    }

    // 3. Advance wave
    this.wave++;
    this.phase = 'prep';
    this.timer = this.wavePrepSec;

    // Rotate Trade Zone & Spawn new Hidden Pokeball
    if (this.config.trade) this._rotateTradeZone();
    if (this.config.hunt) this._spawnPokeball();

    // Run AI Prep for all alive AI opponents so their armies keep scaling richly!
    for (const p of this.players) {
      if (!p.isHuman && !p.dead) {
        this._runAIPrep(p, false);
      }
    }

    const incomeMsg = this.wave - 1 <= this.incomeCapWave
      ? `收入 +${this.config.income * (this.wave - 1)}G`
      : `已过${this.incomeCapWave}波停薪`;
    this._broadcast(`✔ 第 ${this.wave - 1} 波结算完成！${incomeMsg} · 野生区 +3 新精灵 · 备战 ${this.wavePrepSec} 秒`);

    if (this.cb.onPhaseChange) this.cb.onPhaseChange('prep');
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  // ==================== SMART AI OPPONENTS (9 LANES) ====================

  _runAIPrep(p, isOpening) {
    // AI hires Berry Harvesters early/mid game
    if (p.harvesters < 3 && p.gold >= 1600 && Math.random() < 0.4) {
      p.gold -= 500;
      p.harvesters++;
    }
    // Spend berries on tech
    if (p.berry >= 600) {
      const el = p.finders[0] === 'random' ? ELEMENT_CYCLE[p.idx % 7] : p.finders[0];
      const tKey = ['hp', 'aspd', 'armor'][randInt(0, 2)];
      if (p.tech[el][tKey] < 4) {
        p.berry -= 600;
        p.tech[el][tKey]++;
      }
    }

    // Keep AI army dense & exciting like real PC lobbies (target 8~24 units!)
    const targetCount = Math.min(26, isOpening ? randInt(7, 11) : Math.min(24, 7 + Math.floor(this.wave * 0.9)));
    let safety = 0;
    while (p.owned.length < targetCount && p.wilds.length > 0 && safety < 20) {
      safety++;
      // Prefer affordable non-legendary or 1 legendary
      const pickIdx = p.wilds.findIndex(w => {
        const d = UNITS[w.typeId];
        return d && p.gold >= d.catchCost && (!d.legendary || !p.hasLegendary);
      });
      if (pickIdx < 0) break;
      const w = p.wilds[pickIdx];
      const d = UNITS[w.typeId];
      p.wilds.splice(pickIdx, 1);
      if (randInt(1, 100) <= d.catchRate) {
        p.gold -= d.catchCost;
        if (d.legendary) p.hasLegendary = true;
        this._addOwnedUnit(p, w.typeId, d.catchCost);
      }
    }

    // AI Trade Zone check
    if (this.config.trade && this.tradeOffers.length > 0) {
      for (const offer of this.tradeOffers) {
        const m = this.findTradeMatch(p, offer.give);
        if (m && UNITS[offer.getId]) {
          m.typeId = offer.getId;
          m.maxHp = this._calcMaxHp(p, UNITS[offer.getId]);
          m.hp = m.maxHp;
        }
      }
    }

    // AI evolves its units spending ~80% of gold (saving ~20% for interest like veteran players!)
    const reserve = Math.floor(p.gold * 0.18);
    let evoGuard = 0;
    while (p.gold > reserve && evoGuard < 18) {
      evoGuard++;
      const upgradable = p.owned
        .map(u => {
          const d = UNITS[u.typeId];
          const nid = d?.next?.[0];
          const nd = nid ? UNITS[nid] : null;
          return nd && p.gold - nd.cost >= reserve ? { u, nid, nd } : null;
        })
        .filter(Boolean)
        .sort((a, b) => a.nd.cost - b.nd.cost);
      if (upgradable.length === 0) break;
      const pick = upgradable[randInt(0, Math.min(2, upgradable.length - 1))];
      p.gold -= pick.nd.cost;
      pick.u.invested += pick.nd.cost;
      pick.u.typeId = pick.nid;
      pick.u.maxHp = this._calcMaxHp(p, pick.nd);
      pick.u.hp = pick.u.maxHp;
    }
  }

  _addFloat(p, x, y, text, color, big = false) {
    p.floatTexts.push({ x, y, text, color, big, life: big ? 1.25 : 0.85 });
  }

  _broadcast(msg) {
    if (this.cb.onBroadcast) this.cb.onBroadcast(msg);
  }
}
