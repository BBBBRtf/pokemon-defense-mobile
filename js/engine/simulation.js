// Core 10-Player Cyclic Clone Combat & Signature-Skill Simulation Engine
// 《暗渊灵契 · 遗迹决斗》 ABYSSAL PACT: RELIC DUEL

import {
  ELEMENTS,
  ELEMENT_CYCLE,
  BERRY_TECH_TYPES,
  RELIC_EXCLUSIVES,
  WILD_POOLS,
  LEGENDARIES,
  TRADE_SLOTS,
  SURVIVAL_WAVES,
  UNITS,
  getTypeMultiplier,
} from '../data/creatures.js';
import { ZONES } from './renderer.js';
import { sfx } from './audio.js';
import {
  resolveVisualSchool,
  SCHOOL_STYLE,
  pushVfx,
  spawnTeslaSpray,
  spawnFreezeSnap,
  spawnElementalImpact,
  stepVfxList,
} from './vfx.js';

const AI_NAMES = [
  '我方契约师', '暗影猎手', '雷霆领主', '霜寒领主', '炎魔战神',
  '虚空行者', '苍龙骑士', '深渊术士', '苍翠贤者', '血刃统帅',
];

let NEXT_UID = 1;
function uid() { return NEXT_UID++; }

function rand(min, max) { return min + Math.random() * (max - min); }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
function pickWeighted(pool) {
  let total = 0;
  for (const item of pool) total += (item.weight ?? item.w ?? 10);
  let r = Math.random() * total;
  for (const item of pool) {
    r -= (item.weight ?? item.w ?? 10);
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
      trade: config.trade !== false,
      hunt: config.hunt !== false,
    };
    this.cb = callbacks;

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

    if (this.config.mode === 'fast_duel') {
      this.startGold = 2500;
      this.startWilds = 25;
      this.incomeCapWave = 25;
      this.interestPct = 2;
    } else if (this.config.mode === 'duel') {
      this.startGold = 400;
      this.startWilds = 15;
      this.incomeCapWave = 50;
      this.interestPct = 5;
    } else {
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
    this.relicsFound = 0; // Relic orbs found
    this.goldReserve = 0;

    this.tradeOffers = [];
    this.relicOrb = null; // Hidden Relic Soul Orb in Plaza/Lanes
    this.aiRelicTimer = 0;

    this.players = [];
    for (let i = 0; i < 10; i++) {
      this.players.push(this._createPlayer(i));
    }

    if (this.config.trade) this._rotateTradeZone();
    if (this.config.hunt) this._spawnRelicOrb();

    for (let i = 1; i < 10; i++) {
      this._runAIPrep(this.players[i], true);
    }

    this._broadcast(
      this.config.mode === 'fast_duel'
        ? `极速决斗开局！初始 2,500 金 · 野生区已刷新 25 只灵兽（含太古神兽）· ${this.initPrepSec}秒后开波！`
        : `战局开启！${this.initPrepSec}秒后第 1 波来袭！点选灵兽可查看站位与专属能力`
    );
  }

  _createPlayer(idx) {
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
      hazards: [],
      vfx: [],
      floatTexts: [],
      pendingRelicUnits: [],
    };
    this._spawnWildsForPlayer(p, this.startWilds, idx === 0);
    return p;
  }

  get human() { return this.players[0]; }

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
    // 7% chance to roll a Mythic Sovereign matching the finder element (or random)
    if (Math.random() < 0.07 && LEGENDARIES.length > 0) {
      const matching = finderType === 'random'
        ? LEGENDARIES
        : LEGENDARIES.filter(l => UNITS[l.id]?.atk === finderType);
      if (matching.length > 0) return pickWeighted(matching);
      return pickWeighted(LEGENDARIES);
    }
    const el = finderType === 'random'
      ? ELEMENT_CYCLE[randInt(0, ELEMENT_CYCLE.length - 1)]
      : finderType;
    const pool = WILD_POOLS[el] || WILD_POOLS.fire;
    return pickWeighted(pool);
  }

  _spawnWildsForPlayer(p, count, seedShowcase = false) {
    const maxWilds = 36;
    // On human opening, guarantee showcase roles (Magnet Coil AoE, Frost Phoenix / Frost Golem counter-freeze, Flame Breath, Healer, Bomb) so Wave 1 is immediately rich & understandable!
    const guaranteed = seedShowcase
      ? ['mag_coil_1', 'frost_phoenix_1', 'frost_golem_1', 'ember_hound_1', 'bloom_spirit_1', 'volt_orb_1']
      : [];

    for (let i = 0; i < count; i++) {
      if (p.wilds.length >= maxWilds) break;
      const fType = p.finders[i % 2];
      const typeId = i < guaranteed.length ? guaranteed[i] : this._pickWildIdForFinder(fType);
      const def = UNITS[typeId];
      if (!def) continue;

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

  _spawnRelicOrb() {
    const alive = this.players.filter(p => !p.dead);
    const inPlaza = Math.random() < 0.45 || alive.length === 0;
    if (inPlaza) {
      this.relicOrb = {
        active: true,
        zone: 'plaza',
        x: rand(220, 740),
        y: rand(165, 585),
        revealed: false,
      };
    } else {
      const targetP = alive[randInt(0, alive.length - 1)];
      const inWild = Math.random() < 0.5;
      this.relicOrb = {
        active: true,
        zone: `lane_${targetP.idx}`,
        x: rand(ZONES.wallLeft + 55, ZONES.wallRight - 55),
        y: inWild ? rand(ZONES.wildTop + 35, ZONES.wildBottom - 25) : rand(ZONES.battleTop + 40, ZONES.battleBottom - 40),
        revealed: false,
      };
    }
    this.aiRelicTimer = rand(22, 38);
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
      this._addFloat(p, w.x, w.y - 16, '太古神印已满 (1/1)!', '#ff7575', true);
      return { ok: false, reason: '每人限契约 1 只太古神兽' };
    }
    if (p.gold < def.catchCost) {
      sfx.catchFail();
      this._addFloat(p, w.x, w.y - 16, '金币不足!', '#ffd166', true);
      return { ok: false, reason: '金币不足' };
    }

    const roll = randInt(1, 100);
    p.wilds.splice(idx, 1);

    pushVfx(p, {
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
      pushVfx(p, { kind: 'ring', x: w.x, y: w.y, r: 48, color: def.legendary ? '#e0aaff' : '#52d68a', life: 0.48, maxLife: 0.48, lineWidth: 3 });
      pushVfx(p, { kind: 'beam', x: w.x, y: w.y, x2: unit.x, y2: unit.y, color: def.legendary ? '#ffd98a' : '#72efdd', life: 0.42, maxLife: 0.42 });
      pushVfx(p, { kind: 'pillar', x: unit.x, y: unit.y, color: def.legendary ? '#e0aaff' : '#52d68a', life: 0.55, maxLife: 0.55 });
      this._spawnSparks(p, w.x, w.y, def.legendary ? '#ffd98a' : '#72efdd', 10);
      this._addFloat(p, unit.x, unit.y - 22, `契约 ${def.name}!`, def.legendary ? '#ffd98a' : '#7ef2a6', true);
      if (def.legendary) {
        if (this.cb.onShake) this.cb.onShake(7);
        this._broadcast(`★ 太古降临！你成功契约神兽【${def.name}】· ${def.skillName}！`);
      }
      if (this.cb.onHudDirty) this.cb.onHudDirty();
      return { ok: true, unit };
    } else {
      sfx.catchFail();
      pushVfx(p, { kind: 'ring', x: w.x, y: w.y, r: 36, color: '#ff6b6b', life: 0.38, maxLife: 0.38, lineWidth: 2.5 });
      this._spawnSparks(p, w.x, w.y, '#ff6b6b', 8);
      this._addFloat(p, w.x, w.y - 18, '挣脱逃跑!', '#ff8080', true);
      if (this.cb.onHudDirty) this.cb.onHudDirty();
      return { ok: false, reason: '挣脱逃跑了' };
    }
  }

  throwRock(wildUid) {
    const p = this.human;
    const idx = p.wilds.findIndex(w => w.uid === wildUid);
    if (idx < 0) return false;
    const w = p.wilds[idx];
    p.wilds.splice(idx, 1);
    sfx.click();
    pushVfx(p, { kind: 'ring', x: w.x, y: w.y, r: 24, color: '#a8b5c4', life: 0.3, maxLife: 0.3 });
    this._addFloat(p, w.x, w.y - 12, '已驱赶', '#adb5bd', false);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  _addOwnedUnit(p, typeId, investedGold) {
    const def = UNITS[typeId];
    // Smart default row placement using each unit's explicit tactical row ('front' | 'mid' | 'back')!
    // Enemies enter from bottom (y ~ 610) pushing UP toward fence (y = 380):
    // Front = 515..562, Mid = 460..504, Back = 406..448
    const pickY = () => {
      if (def.row === 'front') return rand(516, 564);
      if (def.row === 'back')  return rand(406, 446);
      return rand(460, 504);
    };
    let ux = rand(ZONES.battleLeft + 48, ZONES.battleRight - 48);
    let uy = pickY();
    for (let attempt = 0; attempt < 12; attempt++) {
      if (!p.owned.some(o => Math.hypot(o.x - ux, o.y - uy) < 46)) break;
      ux = rand(ZONES.battleLeft + 48, ZONES.battleRight - 48);
      uy = pickY();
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
    pushVfx(p, { kind: 'pillar', x: u.x, y: u.y, color: '#ffd98a', life: 0.58, maxLife: 0.58 });
    pushVfx(p, { kind: 'ring', x: u.x, y: u.y, r: 54, color: '#ffd98a', life: 0.52, maxLife: 0.52, lineWidth: 3 });
    this._spawnSparks(p, u.x, u.y - 10, '#ffe082', 8);
    this._addFloat(p, u.x, u.y - 24, `✦ 晋升 ${nextDef.name} Lv.${nextDef.lvl}!`, '#ffe082', true);
    if (!silent && this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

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
      this._broadcast(`✦ 批量进阶：${count} 只灵兽晋升为【${nd.name} Lv.${nd.lvl}】！`);
      if (this.cb.onHudDirty) this.cb.onHudDirty();
    } else {
      sfx.catchFail();
    }
    return count;
  }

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
      if (strategy === 'carry') candidates.sort((a, b) => b.carryScore - a.carryScore);
      else candidates.sort((a, b) => a.cost - b.cost);

      const best = candidates[0];
      if (this.evolveOwned(best.u.uid, best.nid, true)) {
        upgraded++;
        progressed = true;
      }
    }
    if (upgraded > 0) {
      sfx.evolve();
      const label = strategy === 'carry' ? '优先主C' : '均升最弱';
      this._broadcast(`✦ 【${label}】一键强化完成：连续进阶 ${upgraded} 次！${floor > 0 ? `（已保留 ${floor}G 利息底线）` : ''}`);
      if (this.cb.onHudDirty) this.cb.onHudDirty();
    } else {
      sfx.catchFail();
      this._broadcast(floor > 0 ? `当前扣除 ${floor}G 利息底线后无足够金币升级` : '当前金币不足以进阶任何灵兽');
    }
    return upgraded;
  }

  // Smart 3-Row Formation Auto-Arrange driven directly by each creature's explicit role ('front' / 'mid' / 'back')!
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
      if (d.row === 'front') front.push(u);
      else if (d.row === 'back') back.push(u);
      else mid.push(u);
    }
    const byPow = (a, b) => (UNITS[b.typeId].hp + UNITS[b.typeId].dps * 5) - (UNITS[a.typeId].hp + UNITS[a.typeId].dps * 5);
    front.sort(byPow);
    mid.sort(byPow);
    back.sort(byPow);

    const placeBand = (arr, yStart, yEnd) => {
      if (arr.length === 0) return;
      const perRow = Math.min(10, Math.max(4, Math.ceil(Math.sqrt(arr.length * 2.4))));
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

    placeBand(front, 518, 566);
    placeBand(mid, 462, 502);
    placeBand(back, 408, 446);

    sfx.click();
    for (const u of p.owned) {
      pushVfx(p, { kind: 'ring', x: u.x, y: u.y, r: 24, color: '#72efdd', life: 0.28, maxLife: 0.28, lineWidth: 1.6 });
    }
    this._broadcast(`⚔ 智能三排布阵：前排扛伤/反冻 ${front.length} · 中排群攻/刺客 ${mid.length} · 后排输出/治疗 ${back.length}`);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  getThreatSummary() {
    if (this.config.mode === 'survival') {
      const id = SURVIVAL_WAVES[Math.min(SURVIVAL_WAVES.length - 1, this.wave - 1)] || 'ember_hound_1';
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
      this._addFloat(p, u.x, u.y - 14, `+${gain} 灵果`, '#7ef2a6', true);
    } else {
      const gain = Math.max(8, Math.floor(u.invested * 0.85));
      p.gold += gain;
      this._addFloat(p, u.x, u.y - 14, `+${gain} 金币`, '#f2cf7c', true);
    }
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
    for (const u of p.owned) {
      const d = UNITS[u.typeId];
      u.maxHp = this._calcMaxHp(p, d);
      u.hp = u.maxHp;
    }
    sfx.evolve();
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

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
    this._addFloat(p, match.x, match.y - 22, `融合获得 ${targetDef.name}!`, '#ffe082', true);
    this._broadcast(`⇄ 融合成功！你用【${offer.giveZh}】换得了【${targetDef.name} Lv.${targetDef.lvl}】！`);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  claimRelicOrbByHuman() {
    if (!this.relicOrb || !this.relicOrb.active) return false;
    this.relicOrb.active = false;
    this.relicsFound++;
    sfx.relicOrb();

    const p = this.human;
    const r = randInt(1, 100);
    let rewardUnitId = null;
    if (r <= 6) rewardUnitId = RELIC_EXCLUSIVES[2];       // 星界魔神!
    else if (r <= 14) rewardUnitId = RELIC_EXCLUSIVES[0]; // 蚀骨魔花
    else if (r <= 22) rewardUnitId = RELIC_EXCLUSIVES[1]; // 裂核晶偶
    else if (r <= 66) {
      const el = ELEMENT_CYCLE[randInt(0, 6)];
      rewardUnitId = pickWeighted(WILD_POOLS[el]);
    }

    if (rewardUnitId && UNITS[rewardUnitId]) {
      const def = UNITS[rewardUnitId];
      if (this.phase === 'battle') {
        p.pendingRelicUnits.push(rewardUnitId);
        this._broadcast(`🔮 你抢先夺得了秘境魂匣！开出【${def.name}】（本波结束后自动入列）！`);
      } else {
        const u = this._addOwnedUnit(p, rewardUnitId, def.catchCost);
        this._addFloat(p, u.x, u.y - 20, `魂匣开出 ${def.name}!`, '#ffd98a', true);
        this._broadcast(`🔮 你抢先夺得了秘境魂匣！直接获得【${def.name}】· ${def.skillName}！`);
      }
    } else {
      const goldGain = Math.max(80, randInt(1, 12 * this.wave) + 180);
      p.gold += goldGain;
      this._broadcast(`🔮 你抢先夺得了秘境魂匣！获得 ${goldGain} 额外金币！`);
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
    const raw = def.speed + (p.tech[def.atk]?.mspd || 0) * 35;
    return Math.max(32, Math.min(132, raw * 0.25));
  }

  _calcAttackRange(def) {
    return Math.max(34, Math.min(208, def.range * 0.34));
  }

  _calcAttackCooldown(p, def, auraBonus, berserkBonus = 0) {
    const techBonus = (p.tech[def.atk]?.aspd || 0) * 0.06;
    return Math.max(0.22, def.cd / (1 + techBonus + auraBonus + berserkBonus));
  }

  // ==================== MAIN SIMULATION TICK ====================

  update(rawDt) {
    if (this.phase === 'gameover') return;
    const dt = Math.min(0.06, rawDt) * this.speedMult;

    for (const p of this.players) {
      if (p.dead) continue;

      if (p.harvesters > 0) {
        p.harvesterTick += dt;
        if (p.harvesterTick >= 3.0) {
          p.harvesterTick -= 3.0;
          p.berry += p.harvesters * 35;
          if (p.isHuman && this.cb.onHudDirty) this.cb.onHudDirty();
        }
      }

      // Gentle wild roaming with clean separation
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

      stepVfxList(p.vfx, dt);
      for (let i = p.floatTexts.length - 1; i >= 0; i--) {
        const ft = p.floatTexts[i];
        ft.y -= 24 * dt;
        ft.life -= dt;
        if (ft.life <= 0) p.floatTexts.splice(i, 1);
      }
    }

    if (this.config.hunt && this.relicOrb && this.relicOrb.active) {
      this.aiRelicTimer -= dt;
      if (this.aiRelicTimer <= 0) {
        const aliveAIs = this.players.filter(p => !p.isHuman && !p.dead);
        if (aliveAIs.length > 0) {
          const winner = aliveAIs[randInt(0, aliveAIs.length - 1)];
          this.relicOrb.active = false;
          winner.gold += 160 + this.wave * 12;
          this._broadcast(`⚡ 【${winner.name}】抢先夺得了本回合秘境魂匣！`);
          if (this.cb.onHudDirty) this.cb.onHudDirty();
        }
      }
    }

    this.timer -= dt;
    if (this.phase === 'prep') {
      if (this.timer <= 0) {
        this._startWaveBattle();
      }
    } else if (this.phase === 'battle') {
      this._updateCombat(dt);
      const anyEnemiesLeft = this.players.some(p => !p.dead && p.enemies.length > 0);
      if (!anyEnemiesLeft || this.timer <= 0) {
        this._endWaveBattle();
      }
    }
  }

  // ==================== WAVE START / CLONE BATTLE / WAVE END ====================

  _startWaveBattle() {
    this.phase = 'battle';
    this.timer = 120;
    sfx.waveHorn();

    if (this.config.trade && this.autoTrade) {
      for (let s = 0; s < this.tradeOffers.length; s++) {
        if (this.findTradeMatch(this.human, this.tradeOffers[s].give)) {
          this.executeTrade(s);
        }
      }
    }

    for (const p of this.players) {
      if (p.dead) continue;
      p.clones = p.owned.map(u => this._makeBattleActor(p, u, 'ally'));
      p.enemies = [];
      p.projectiles = [];
      p.hazards = [];
    }

    if (this.config.mode === 'survival') {
      const waveIdx = Math.min(SURVIVAL_WAVES.length - 1, this.wave - 1);
      const baseTypeId = SURVIVAL_WAVES[waveIdx] || 'ember_hound_1';
      const baseDef = UNITS[baseTypeId] || UNITS.ember_hound_1;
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
      for (const p of this.players) {
        if (p.dead) continue;
        const leftIdx = this.getLeftNeighborIdx(p.idx);
        const attacker = this.players[leftIdx];
        if (attacker.idx === p.idx) continue;
        for (const src of attacker.owned) {
          const relY = (src.y - ZONES.battleTop) / (ZONES.battleBottom - ZONES.battleTop);
          const spawnY = ZONES.enemySpawnTop + Math.max(0, Math.min(1, 1 - relY)) * (ZONES.enemySpawnBottom - ZONES.enemySpawnTop);
          const enemy = this._makeBattleActor(attacker, { typeId: src.typeId, x: src.x, y: spawnY }, 'enemy');
          p.enemies.push(enemy);
        }
      }
      const leftP = this.players[this.getLeftNeighborIdx(0)];
      this._broadcast(`⚔ 第 ${this.wave} 波开战！【${leftP.name}】的 ${this.human.enemies.length} 只镜像军团正在进攻你！`);
    }

    if (this.cb.onPhaseChange) this.cb.onPhaseChange('battle');
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  _makeBattleActor(ownerPlayer, src, side) {
    const def = UNITS[src.typeId];
    const maxHp = this._calcMaxHp(ownerPlayer, def);
    const startShield = def.skillId === 'iron_wall' ? Math.round(maxHp * 0.28) : 0;
    return {
      uid: uid(),
      typeId: src.typeId,
      ownerIdx: ownerPlayer.idx,
      side,
      x: src.x,
      y: src.y,
      hp: maxHp,
      maxHp,
      shieldHp: startShield,
      dmg: def.dmg,
      armor: this._calcArmor(ownerPlayer, def),
      armorShred: 0,
      range: this._calcAttackRange(def),
      speed: this._calcMoveSpeed(ownerPlayer, def),
      atkTimer: rand(0.05, 0.32),
      energy: randInt(10, 42),
      maxEnergy: 100,
      school: resolveVisualSchool(def),
      skillId: def.skillId,
      freezeTimer: 0,        // True solid ice immobilization!
      freezeImmunity: 0,     // Brief cooldown after thawing so freeze feels fair & dramatic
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
      traits: def.traits || [],
    };
  }

  _updateCombat(dt) {
    for (const p of this.players) {
      if (p.dead) continue;

      // 1. Update persistent ground hazards (Lava Pools & Poison Clouds!)
      for (let i = p.hazards.length - 1; i >= 0; i--) {
        const hz = p.hazards[i];
        hz.life -= dt;
        hz.tick -= dt;
        if (hz.tick <= 0) {
          hz.tick = 0.5;
          const victims = hz.side === 'ally' ? p.enemies : p.clones;
          for (const v of victims) {
            if (v.hp <= 0) continue;
            if (Math.hypot(v.x - hz.x, v.y - hz.y) <= hz.r) {
              v.hp -= hz.dps;
              v.hitFlash = 0.06;
              if (hz.kind === 'lava') v.burnTimer = Math.max(v.burnTimer, 1.4);
              if (hz.kind === 'venom') v.armorShred = Math.min(6, (v.armorShred || 0) + 1);
            }
          }
        }
        if (hz.life <= 0) p.hazards.splice(i, 1);
      }

      // 2. Update projectiles
      for (let i = p.projectiles.length - 1; i >= 0; i--) {
        const pr = p.projectiles[i];
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.life -= dt;
        if (pr.school === 'fire' && Math.random() < 0.38) {
          pushVfx(p, { kind: 'flame_puff', x: pr.x, y: pr.y, vx: 0, vy: -18, r: 4, life: 0.2, maxLife: 0.2 });
        } else if (pr.school === 'ice' && Math.random() < 0.38) {
          pushVfx(p, { kind: 'ice_shard', x: pr.x, y: pr.y, vx: (Math.random() - 0.5) * 20, vy: 10, rot: Math.random() * 3, r: 3.5, life: 0.22, maxLife: 0.22 });
        }
        const target = pr.target;
        const hit = target && target.hp > 0 && Math.hypot(pr.x - target.x, pr.y - target.y) <= 20;
        if (hit || pr.life <= 0) {
          if (target && target.hp > 0) {
            this._applyHit(p, pr.attacker, target, pr.aoe, pr.isUlt, pr.powerMult || 1.0);
          }
          p.projectiles.splice(i, 1);
        }
      }

      // 3. Step both armies
      this._stepArmy(p, p.clones, p.enemies, dt, 'ally');
      this._stepArmy(p, p.enemies, p.clones, dt, 'enemy');

      // 4. Cleanup dead units (triggering Revive, Self-Destruct Supernova, Shattering Frozen Death!)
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
      if (u.freezeImmunity > 0) u.freezeImmunity -= dt;
      if (u.burnTimer > 0) {
        u.burnTimer -= dt;
        u.hp -= Math.max(1, u.maxHp * 0.022 * dt);
      }

      // TRUE SOLID FREEZE IMMOBILIZATION (completely stops movement & attacks until ice shatters!)
      if (u.freezeTimer > 0) {
        u.freezeTimer -= dt;
        if (u.freezeTimer <= 0) {
          // Shatter ice prism on thaw!
          spawnElementalImpact(lanePlayer, u.x, u.y - 4, 'ice', 0.7);
        }
        continue;
      }
      if (u.stunTimer > 0) {
        u.stunTimer -= dt;
        continue;
      }

      const def = UNITS[u.typeId];
      if (!def) continue;

      if (u.traits.includes('regen') && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.035 * dt);
      }

      // Nearby friendly aura_atk boost
      let auraAtk = 0;
      for (const ally of myArmy) {
        if (ally !== u && ally.hp > 0 && ally.traits.includes('aura_atk') && Math.hypot(ally.x - u.x, ally.y - u.y) < 130) {
          auraAtk = Math.max(auraAtk, 0.30);
        }
      }

      // Berserk bonus for War Bear (faster as HP drops!)
      const berserkBonus = u.skillId === 'berserk_roar'
        ? Math.max(0, (1 - u.hp / Math.max(1, u.maxHp)) * 0.75)
        : 0;

      // Find nearest living foe (or lowest-HP foe for Execute Assassin!)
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

      const effSpeed = u.speed * (u.slowTimer > 0 ? 0.52 : 1);

      if (nearest && bestDist <= u.range) {
        if (Math.abs(nearest.x - u.x) > 4) u.facing = nearest.x >= u.x ? 1 : -1;
        u.atkTimer -= dt;
        if (u.atkTimer <= 0) {
          const ownerP = this.players[u.ownerIdx];
          u.atkTimer = this._calcAttackCooldown(ownerP, def, auraAtk, berserkBonus) * (u.slowTimer > 0 ? 1.42 : 1);
          const dx = nearest.x - u.x;
          const dy = nearest.y - u.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const nx = dx / dist, ny = dy / dist;
          const school = u.school || 'normal';
          const style = SCHOOL_STYLE[school] || SCHOOL_STYLE.normal;

          // Charge Ultimate Energy
          u.energy = Math.min(u.maxEnergy, (u.energy || 0) + (def.legendary ? 28 : 24));
          const triggerUlt = u.energy >= u.maxEnergy;

          if (triggerUlt) {
            u.energy = 0;
            this._castSignatureUltimate(lanePlayer, u, nearest, myArmy, foes, school, style, def);
          } else {
            this._performBasicSkillAttack(lanePlayer, u, nearest, myArmy, foes, nx, ny, dist, school, style, def);
          }
        }
      } else if (nearest) {
        const dx = nearest.x - u.x;
        const dy = nearest.y - u.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        if (Math.abs(dx) > 4) u.facing = dx >= 0 ? 1 : -1;
        u.isMoving = true;
        u.walkPhase += dt * (effSpeed * 0.18);
        let vx = (dx / dist) * effSpeed;
        let vy = (dy / dist) * effSpeed;
        for (const other of myArmy) {
          if (other === u || other.hp <= 0) continue;
          const sx = u.x - other.x, sy = u.y - other.y;
          const sd = Math.hypot(sx, sy);
          if (sd > 0.1 && sd < 42) {
            vx += (sx / sd) * 58;
            vy += (sy / sd) * 58;
          }
        }
        u.x = Math.max(ZONES.battleLeft + 24, Math.min(ZONES.battleRight - 24, u.x + vx * dt));
        u.y = Math.max(ZONES.battleTop + 8, Math.min(ZONES.battleBottom - 10, u.y + vy * dt));
      } else if (side === 'enemy') {
        u.y -= effSpeed * 1.15 * dt;
        if (u.y <= ZONES.battleTop + 8) {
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

  // Every creature family executes its OWN signature visual & gameplay basic attack!
  _performBasicSkillAttack(lanePlayer, u, nearest, myArmy, foes, nx, ny, dist, school, style, def) {
    const sk = u.skillId;
    u.castAnim = 0.22;

    // 1. ⚡ 磁暴魔偶 / 暴风雷龙 — RADIAL TESLA LIGHTNING SPRAY OUTWARD IN ALL DIRECTIONS!
    if (sk === 'tesla_spray') {
      u.lungeX = nx * 5;
      u.lungeY = ny * 5;
      const sprayRadius = 148;
      const nearby = foes
        .filter(f => f.hp > 0 && Math.hypot(f.x - u.x, f.y - u.y) <= sprayRadius)
        .sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))
        .slice(0, def.stage >= 3 ? 5 : 4);
      const targets = nearby.length > 0 ? nearby : [nearest];
      spawnTeslaSpray(lanePlayer, u.x, u.y, targets, sprayRadius, false);
      if (lanePlayer.isHuman) sfx.elementHit('lightning', false);
      for (const t of targets) {
        this._applyHit(lanePlayer, u, t, false, false, t === nearest ? 0.92 : 0.68, true);
      }
      return;
    }

    // 2. ⚡ 天穹雷鹏 — 3-HOP CHAIN LIGHTNING!
    if (sk === 'sky_thunder') {
      const hitSet = [nearest];
      let prev = nearest;
      pushVfx(lanePlayer, { kind: 'lightning', x: u.x, y: u.y - 12, x2: nearest.x, y2: nearest.y - 8, color: '#ffe14d', thick: true, life: 0.24, maxLife: 0.24 });
      this._applyHit(lanePlayer, u, nearest, false, false, 1.0, true);
      for (let hop = 0; hop < 2; hop++) {
        const nextF = foes.find(f => f.hp > 0 && !hitSet.includes(f) && Math.hypot(f.x - prev.x, f.y - prev.y) < 120);
        if (!nextF) break;
        hitSet.push(nextF);
        pushVfx(lanePlayer, { kind: 'lightning', x: prev.x, y: prev.y - 8, x2: nextF.x, y2: nextF.y - 8, color: '#7dd3fc', life: 0.22, maxLife: 0.22 });
        this._applyHit(lanePlayer, u, nextF, false, false, 0.7, true);
        prev = nextF;
      }
      if (lanePlayer.isHuman) sfx.elementHit('lightning', false);
      return;
    }

    // 3. 💚 灵花祭司 / 极光灵蛟 / 森罗圣鹿 — HEALING BEAM TO WOUNDED ALLY + LEAF/WATER SHOT!
    if (sk === 'ally_heal' || sk === 'forest_sanctuary') {
      const wounded = myArmy
        .filter(a => a.hp > 0 && a.hp < a.maxHp * 0.96)
        .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp));
      if (wounded.length > 0) {
        const targetAlly = wounded[0];
        const healAmt = Math.round((u.dmg * 1.15 + targetAlly.maxHp * 0.04) * (this.timer < 75 ? 0.5 : 1));
        targetAlly.hp = Math.min(targetAlly.maxHp, targetAlly.hp + healAmt);
        pushVfx(lanePlayer, { kind: 'heal_beam', x: u.x, y: u.y - 10, x2: targetAlly.x, y2: targetAlly.y - 8, life: 0.36, maxLife: 0.36 });
        pushVfx(lanePlayer, { kind: 'heal_plus', x: targetAlly.x + (Math.random() - 0.5) * 14, y: targetAlly.y - 12, vy: -32, life: 0.48, maxLife: 0.48 });
        if (lanePlayer.isHuman && lanePlayer.floatTexts.length < 24 && Math.random() < 0.45) {
          this._addFloat(lanePlayer, targetAlly.x, targetAlly.y - 18, `💚 +${healAmt}`, '#6ee7b7', false);
        }
      }
      // Also shoot a crisp projectile at nearest enemy
      const spd = 390;
      lanePlayer.projectiles.push({
        x: u.x + nx * 12, y: u.y - 8 + ny * 10, vx: nx * spd, vy: ny * spd,
        life: dist / spd + 0.14, color: style.main, school, radius: 4.8,
        attacker: u, target: nearest, aoe: false, isUlt: false,
      });
      return;
    }

    // 4. 💧 潮歌海妖 — STRAIGHT PIERCING HYDRO LASER BEAM!
    if (sk === 'hydro_beam') {
      const endX = u.x + nx * Math.max(dist + 55, 165);
      const endY = u.y - 8 + ny * Math.max(dist + 55, 165);
      pushVfx(lanePlayer, { kind: 'beam', x: u.x, y: u.y - 10, x2: endX, y2: endY, color: '#38bdf8', life: 0.24, maxLife: 0.24 });
      if (lanePlayer.isHuman) sfx.elementHit('water', false);
      for (const f of foes) {
        if (f.hp <= 0) continue;
        // Point-to-segment distance check along beam!
        const vx = endX - u.x, vy = endY - (u.y - 8);
        const len2 = Math.max(1, vx * vx + vy * vy);
        const proj = Math.max(0, Math.min(1, ((f.x - u.x) * vx + (f.y - (u.y - 8)) * vy) / len2));
        const px = u.x + proj * vx, py = (u.y - 8) + proj * vy;
        if (Math.hypot(f.x - px, f.y - py) <= 28) {
          this._applyHit(lanePlayer, u, f, false, false, f === nearest ? 1.0 : 0.72, false);
        }
      }
      return;
    }

    // 5. 🔥 炎牙魔犬 / 炼狱炎龙 — WIDE SWEEPING FLAME / DRAGON BREATH CONE!
    if (sk === 'flame_breath' || sk === 'dragon_inferno') {
      u.lungeX = nx * 8;
      u.lungeY = ny * 8;
      pushVfx(lanePlayer, {
        kind: 'flame_cone', x: u.x, y: u.y - 8, x2: nearest.x, y2: nearest.y - 6,
        color: style.main, wide: sk === 'dragon_inferno', life: 0.3, maxLife: 0.3,
      });
      if (lanePlayer.isHuman) sfx.elementHit(school, false);
      this._applyHit(lanePlayer, u, nearest, true, false, 1.0);
      return;
    }

    // 6. 🌊 沧澜钳魔 — TIDAL PUSH KNOCKBACK WAVE!
    if (sk === 'tidal_push') {
      u.lungeX = nx * 16;
      u.lungeY = ny * 14;
      pushVfx(lanePlayer, { kind: 'tidal_wave', x: u.x, y: u.y - 4, angle: Math.atan2(ny, nx), life: 0.32, maxLife: 0.32 });
      this._applyHit(lanePlayer, u, nearest, true, false, 1.0);
      // Physically shove enemy back away from our defense line!
      const pushDir = u.side === 'ally' ? 1 : -1;
      for (const f of foes) {
        if (f.hp > 0 && Math.hypot(f.x - nearest.x, f.y - nearest.y) <= 58) {
          f.y = Math.max(ZONES.battleTop + 14, Math.min(ZONES.battleBottom - 12, f.y + pushDir * 24));
          f.knockY = pushDir * 14;
        }
      }
      return;
    }

    // 7. 🌋 熔岩魔怪 — ERUPTS PERSISTENT BUBBLING LAVA POOL!
    if (sk === 'lava_pool') {
      u.lungeX = nx * 14;
      u.lungeY = ny * 12;
      pushVfx(lanePlayer, { kind: 'slash', x: (u.x + nearest.x) * 0.5, y: (u.y + nearest.y) * 0.5 - 6, angle: Math.atan2(ny, nx), r: 28, color: '#ff6b2b', life: 0.22, maxLife: 0.22 });
      this._applyHit(lanePlayer, u, nearest, true, false, 1.0);
      if (lanePlayer.hazards.length < 14) {
        lanePlayer.hazards.push({ kind: 'lava', side: u.side, x: nearest.x, y: nearest.y + 6, r: 44, dps: Math.max(6, Math.round(u.dmg * 0.32)), life: 2.6, tick: 0.4 });
        pushVfx(lanePlayer, { kind: 'lava_pool', x: nearest.x, y: nearest.y + 6, r: 44, life: 2.6, maxLife: 2.6 });
      }
      return;
    }

    // 8. ❄️ 霜翼冰凰 — MULTI-SPEAR FROST VOLLEY!
    if (sk === 'phoenix_freeze') {
      const targets = foes
        .filter(f => f.hp > 0 && Math.hypot(f.x - u.x, f.y - u.y) <= u.range + 45)
        .slice(0, 3);
      for (const t of targets) {
        const tdx = t.x - u.x, tdy = t.y - u.y;
        const td = Math.max(1, Math.hypot(tdx, tdy));
        const spd = 450;
        lanePlayer.projectiles.push({
          x: u.x + (tdx / td) * 14, y: u.y - 10,
          vx: (tdx / td) * spd, vy: (tdy / td) * spd,
          life: td / spd + 0.14, color: '#6ce5ff', school: 'ice', radius: 6.4,
          attacker: u, target: t, aoe: false, isUlt: false, powerMult: t === nearest ? 1.0 : 0.72,
        });
      }
      return;
    }

    // 9. DEFAULT RANGED / MELEE SIGNATURE ATTACKS
    if (u.range >= 65) {
      u.lungeX = nx * 7;
      u.lungeY = ny * 7;
      if (school === 'lightning') {
        pushVfx(lanePlayer, { kind: 'lightning', x: u.x, y: u.y - 12, x2: nearest.x, y2: nearest.y - 8, color: '#ffe14d', life: 0.22, maxLife: 0.22 });
        this._applyHit(lanePlayer, u, nearest, u.traits.includes('aoe'), false);
      } else {
        const spd = school === 'ice' ? 440 : 395;
        lanePlayer.projectiles.push({
          x: u.x + nx * 14, y: u.y - 8 + ny * 10,
          vx: nx * spd, vy: ny * spd,
          life: dist / spd + 0.14, color: style.main, school,
          radius: def.legendary ? 6.8 : 5.0,
          attacker: u, target: nearest, aoe: u.traits.includes('aoe'), isUlt: false,
        });
      }
    } else {
      u.lungeX = nx * 16;
      u.lungeY = ny * 14;
      if (school === 'psychic' || school === 'poison') {
        pushVfx(lanePlayer, { kind: 'shadow_claw', x: nearest.x, y: nearest.y - 8, angle: Math.atan2(ny, nx), color: style.main, life: 0.24, maxLife: 0.24 });
      } else {
        pushVfx(lanePlayer, {
          kind: 'slash', x: (u.x + nearest.x) * 0.5, y: (u.y + nearest.y) * 0.5 - 8,
          angle: Math.atan2(ny, nx), r: def.legendary ? 34 : 25,
          color: style.main, life: 0.22, maxLife: 0.22,
        });
      }
      this._applyHit(lanePlayer, u, nearest, u.traits.includes('aoe'), false);
    }
  }

  // Signature Elemental Ultimate Spell (fires at 100% energy bar!)
  _castSignatureUltimate(lanePlayer, u, target, myArmy, foes, school, style, def) {
    const sk = u.skillId;
    u.castAnim = 0.36;
    const dx = target.x - u.x, dy = target.y - u.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    u.lungeX = (dx / dist) * 14;
    u.lungeY = (dy / dist) * 14;

    // Spinning Arcane Magic Sigil beneath every ulting caster!
    pushVfx(lanePlayer, { kind: 'cast_sigil', x: u.x, y: u.y + 8, r: def.legendary ? 46 : 32, color: style.main, life: 0.45, maxLife: 0.45 });

    if (lanePlayer.isHuman) {
      sfx.elementHit(school, true);
      if ((u.side === 'ally' || def.legendary) && lanePlayer.floatTexts.length < 24) {
        this._addFloat(lanePlayer, u.x, u.y - 28, `✦ ${def.skillName}`, style.hi, true);
      }
      if (def.legendary && this.cb.onShake) this.cb.onShake(6);
    }

    // 1. ⚡ 磁暴魔偶 ULTIMATE: 360-DEGREE OVERLOAD TESLA STORM WEB!
    if (sk === 'tesla_spray') {
      const victims = foes
        .filter(f => f.hp > 0 && Math.hypot(f.x - u.x, f.y - u.y) <= 185)
        .slice(0, 6);
      const list = victims.length > 0 ? victims : [target];
      spawnTeslaSpray(lanePlayer, u.x, u.y, list, 185, true);
      for (const v of list) {
        v.stunTimer = Math.max(v.stunTimer, 0.75);
        this._applyHit(lanePlayer, u, v, false, true, 1.55, true);
      }
      return;
    }

    // 2. ❄️ 霜翼冰凰 / 极地冰刺 / 寒霜晶卫 ULTIMATE: BLIZZARD FREEZE CYCLONE!
    if (sk === 'phoenix_freeze' || sk === 'frost_spikes' || sk === 'counter_freeze') {
      if (sk === 'counter_freeze') {
        u.shieldHp = (u.shieldHp || 0) + Math.round(u.maxHp * 0.22);
      }
      const cx = sk === 'counter_freeze' ? u.x : target.x;
      const cy = sk === 'counter_freeze' ? u.y : target.y;
      const rad = sk === 'phoenix_freeze' ? 128 : 96;
      pushVfx(lanePlayer, { kind: 'blizzard', x: cx, y: cy, r: rad, life: 0.72, maxLife: 0.72 });
      spawnFreezeSnap(lanePlayer, cx, cy, sk === 'phoenix_freeze' ? 1.65 : 1.3);
      if (lanePlayer.isHuman) sfx.freezeSnap();
      const hits = foes.filter(f => f.hp > 0 && Math.hypot(f.x - cx, f.y - cy) <= rad).slice(0, 6);
      for (const f of hits) {
        this._applySolidFreeze(lanePlayer, f, sk === 'phoenix_freeze' ? 1.75 : 1.25);
        this._applyHit(lanePlayer, u, f, false, true, f === target ? 1.65 : 1.05, true);
      }
      return;
    }

    // 3. ⚡ 天穹雷鹏 / 雷鸣图腾 ULTIMATE: SKY THUNDER PILLARS!
    if (sk === 'sky_thunder' || sk === 'aura_haste') {
      const strikes = foes.filter(f => f.hp > 0).slice(0, sk === 'sky_thunder' ? 4 : 2);
      for (const f of strikes) {
        pushVfx(lanePlayer, { kind: 'lightning', x: f.x + (Math.random() - 0.5) * 14, y: f.y - 175, x2: f.x, y2: f.y, color: '#ffe14d', thick: true, life: 0.34, maxLife: 0.34 });
        pushVfx(lanePlayer, { kind: 'pillar', x: f.x, y: f.y, color: '#ffe14d', width: 32, life: 0.32, maxLife: 0.32 });
        spawnElementalImpact(lanePlayer, f.x, f.y, 'lightning', 1.45);
        f.stunTimer = Math.max(f.stunTimer, 0.85);
        this._applyHit(lanePlayer, u, f, false, true, 1.55, true);
      }
      return;
    }

    // 4. 🔥 赤焰灵狐 / 炽翼火凰 ULTIMATE: FALLING SKY METEOR!
    if (sk === 'fire_meteor') {
      pushVfx(lanePlayer, { kind: 'sky_meteor', x: target.x, y: target.y, life: 0.42, maxLife: 0.42 });
      spawnElementalImpact(lanePlayer, target.x, target.y, 'fire', 1.75);
      if (lanePlayer.isHuman && this.cb.onShake) this.cb.onShake(5);
      const hits = foes.filter(f => f.hp > 0 && Math.hypot(f.x - target.x, f.y - target.y) <= 98).slice(0, 5);
      for (const f of hits) this._applyHit(lanePlayer, u, f, false, true, f === target ? 1.8 : 1.05, true);
      return;
    }

    // 5. ⚡👁 迅雷影豹 / 影刃刺客 ULTIMATE: BLINK TELEPORT ASSASSINATE!
    if (sk === 'blink_strike' || sk === 'execute_slash') {
      const aliveFoes = foes.filter(f => f.hp > 0);
      let victim = target;
      if (aliveFoes.length > 0) {
        if (sk === 'execute_slash') {
          victim = aliveFoes.sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
        } else {
          // Teleport to farthest backline enemy!
          victim = aliveFoes.sort((a, b) => Math.hypot(b.x - u.x, b.y - u.y) - Math.hypot(a.x - u.x, a.y - u.y))[0];
        }
      }
      const ox = u.x, oy = u.y;
      u.x = Math.max(ZONES.battleLeft + 26, Math.min(ZONES.battleRight - 26, victim.x + (Math.random() < 0.5 ? -26 : 26)));
      u.y = Math.max(ZONES.battleTop + 14, Math.min(ZONES.battleBottom - 14, victim.y));
      pushVfx(lanePlayer, { kind: 'blink_trail', x: ox, y: oy - 10, x2: u.x, y2: u.y - 10, color: style.main, life: 0.34, maxLife: 0.34 });
      pushVfx(lanePlayer, { kind: 'shadow_claw', x: victim.x, y: victim.y - 8, angle: -0.7, color: style.main, life: 0.32, maxLife: 0.32 });
      const execMult = (sk === 'execute_slash' && victim.hp < victim.maxHp * 0.45) ? 2.6 : 2.15;
      this._applyHit(lanePlayer, u, victim, false, true, execMult, false);
      return;
    }

    // 6. 💚 灵花祭司 / 森罗圣鹿 ULTIMATE: MULTI-ALLY HEALING WAVE!
    if (sk === 'ally_heal' || sk === 'forest_sanctuary') {
      const wounded = myArmy
        .filter(a => a.hp > 0)
        .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))
        .slice(0, sk === 'forest_sanctuary' ? 5 : 3);
      for (const a of wounded) {
        const healAmt = Math.round((u.dmg * 1.6 + a.maxHp * 0.08) * (this.timer < 75 ? 0.5 : 1));
        a.hp = Math.min(a.maxHp, a.hp + healAmt);
        pushVfx(lanePlayer, { kind: 'heal_beam', x: u.x, y: u.y - 10, x2: a.x, y2: a.y - 8, life: 0.45, maxLife: 0.45 });
        pushVfx(lanePlayer, { kind: 'ring', x: a.x, y: a.y, r: 36, color: '#4ade80', life: 0.4, maxLife: 0.4, lineWidth: 2.6 });
        pushVfx(lanePlayer, { kind: 'heal_plus', x: a.x, y: a.y - 14, vy: -36, life: 0.55, maxLife: 0.55 });
      }
      if (sk === 'forest_sanctuary') {
        spawnElementalImpact(lanePlayer, target.x, target.y, 'grass', 1.6);
        this._applyHit(lanePlayer, u, target, true, true, 1.4);
      }
      return;
    }

    // 7. 👁 星界学徒 / 虚空主宰 / 星界魔神 ULTIMATE: GRAVITY PULL VORTEX + PSYCHIC NOVA!
    if (sk === 'void_vortex' || sk === 'astral_rift') {
      pushVfx(lanePlayer, { kind: 'vortex', x: target.x, y: target.y + 6, r: 78, life: 0.9, maxLife: 0.9 });
      if (sk === 'astral_rift') {
        pushVfx(lanePlayer, { kind: 'beam', x: u.x, y: u.y - 10, x2: target.x, y2: target.y - 6, color: '#d946ef', thick: true, life: 0.36, maxLife: 0.36 });
      }
      spawnElementalImpact(lanePlayer, target.x, target.y, 'psychic', 1.7);
      const pulled = foes.filter(f => f.hp > 0 && Math.hypot(f.x - target.x, f.y - target.y) <= 118).slice(0, 6);
      for (const f of pulled) {
        // Physically pull enemies inward toward vortex center!
        f.x += (target.x - f.x) * 0.42;
        f.y += (target.y - f.y) * 0.42;
        f.armorShred = Math.min(6, (f.armorShred || 0) + 2);
        this._applyHit(lanePlayer, u, f, false, true, f === target ? 1.75 : 1.0, true);
      }
      return;
    }

    // 8. 🛡️ 玄铁甲虫 / 玄钢巨蟒 ULTIMATE: GOLDEN IRON WALL SHIELD DOME!
    if (sk === 'iron_wall') {
      const gain = Math.round(u.maxHp * 0.24);
      u.shieldHp = Math.min(Math.round(u.maxHp * 0.42), (u.shieldHp || 0) + gain);
      pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 52, color: '#facc15', life: 0.45, maxLife: 0.45, lineWidth: 4 });
      if (lanePlayer.isHuman) this._addFloat(lanePlayer, u.x, u.y - 22, `🛡️ 护盾 +${gain}`, '#fde047', true);
      spawnElementalImpact(lanePlayer, target.x, target.y, 'fighter', 1.35);
      this._applyHit(lanePlayer, u, target, true, true, 1.35);
      return;
    }

    // 9. ☠ 毒牙幼蛇 / 蚀骨魔花 ULTIMATE: PERSISTENT TOXIC VENOM POOL!
    if (sk === 'venom_cloud') {
      spawnElementalImpact(lanePlayer, target.x, target.y, 'poison', 1.75);
      if (lanePlayer.hazards.length < 14) {
        lanePlayer.hazards.push({ kind: 'venom', side: u.side, x: target.x, y: target.y, r: 64, dps: Math.max(8, Math.round(u.dmg * 0.42)), life: 3.2, tick: 0.4 });
      }
      const hits = foes.filter(f => f.hp > 0 && Math.hypot(f.x - target.x, f.y - target.y) <= 84).slice(0, 5);
      for (const f of hits) {
        f.armorShred = Math.min(6, (f.armorShred || 0) + 2);
        this._applyHit(lanePlayer, u, f, false, true, f === target ? 1.55 : 0.95, true);
      }
      return;
    }

    // 10. 🏹 苍穹猎鹰 ULTIMATE: 5-BOLT SONIC BARRAGE!
    if (sk === 'sonic_barrage') {
      const targets = foes.filter(f => f.hp > 0).slice(0, 5);
      for (let k = 0; k < 5; k++) {
        const t = targets[k % Math.max(1, targets.length)] || target;
        const tdx = t.x - u.x, tdy = t.y - u.y;
        const td = Math.max(1, Math.hypot(tdx, tdy));
        const spd = 480;
        lanePlayer.projectiles.push({
          x: u.x, y: u.y - 8, vx: (tdx / td) * spd, vy: (tdy / td) * spd,
          life: td / spd + 0.14, color: '#f8fafc', school: 'normal', radius: 5.5,
          attacker: u, target: t, aoe: false, isUlt: true, powerMult: 0.85,
        });
      }
      return;
    }

    // 11. ✊ 碎岩傀儡 / 黑曜巨神 / 斗气武徒 & 🔥🐉 炎龙/烈焰/水炮 ULTIMATES!
    if (school === 'fire' || school === 'dragon') {
      pushVfx(lanePlayer, { kind: 'flame_cone', x: u.x, y: u.y - 10, x2: target.x, y2: target.y - 4, color: style.main, wide: true, life: 0.42, maxLife: 0.42 });
      spawnElementalImpact(lanePlayer, target.x, target.y, school, 1.65);
    } else if (school === 'water') {
      pushVfx(lanePlayer, { kind: 'beam', x: u.x, y: u.y - 10, x2: target.x, y2: target.y - 6, color: '#38bdf8', thick: true, life: 0.36, maxLife: 0.36 });
      spawnElementalImpact(lanePlayer, target.x, target.y, 'water', 1.6);
    } else if (school === 'fighter') {
      spawnElementalImpact(lanePlayer, target.x, target.y, 'fighter', 1.8);
      if (lanePlayer.isHuman && this.cb.onShake) this.cb.onShake(5);
    } else {
      spawnElementalImpact(lanePlayer, target.x, target.y, school, 1.5);
    }

    this._applyHit(lanePlayer, u, target, true, true, 1.75);
    const radius = (sk === 'titan_cataclysm' || school === 'dragon') ? 104 : 84;
    let extra = 0;
    for (const f of foes) {
      if (f === target || f.hp <= 0) continue;
      if (Math.hypot(f.x - target.x, f.y - target.y) <= radius && extra < 5) {
        extra++;
        if (sk === 'quake_slam' || sk === 'titan_cataclysm' || sk === 'breaker_combo') {
          f.stunTimer = Math.max(f.stunTimer, sk === 'titan_cataclysm' ? 1.5 : 1.0);
        }
        this._applyHit(lanePlayer, u, f, false, true, 0.95, true);
      }
    }
  }

  _applySolidFreeze(lanePlayer, victim, duration) {
    if (!victim || victim.hp <= 0) return false;
    if ((victim.freezeImmunity || 0) > 0 && victim.freezeTimer <= 0) {
      victim.slowTimer = Math.max(victim.slowTimer, 1.8);
      return false;
    }
    victim.freezeTimer = Math.max(victim.freezeTimer || 0, duration);
    victim.freezeImmunity = duration + 1.8;
    victim.slowTimer = Math.max(victim.slowTimer, duration + 1.4);
    spawnFreezeSnap(lanePlayer, victim.x, victim.y, 1.0);
    if (lanePlayer.isHuman) {
      sfx.freezeSnap();
      if (lanePlayer.floatTexts.length < 28) {
        this._addFloat(lanePlayer, victim.x, victim.y - 22, '❄️ 冰封!', '#a5f3fc', true);
      }
    }
    return true;
  }

  _applyHit(lanePlayer, attacker, target, isAoe, isUlt = false, powerMult = 1.0, skipImpactFx = false) {
    if (!attacker || !target || target.hp <= 0) return;
    const aDef = UNITS[attacker.typeId];
    const tDef = UNITS[target.typeId];
    if (!aDef || !tDef) return;
    const school = attacker.school || 'normal';

    if (target.traits.includes('evade') && !isUlt && Math.random() < 0.30) {
      if (lanePlayer.isHuman && lanePlayer.floatTexts.length < 28) {
        this._addFloat(lanePlayer, target.x, target.y - 12, '闪避', '#c77dff', false);
      }
      return;
    }

    const mult = getTypeMultiplier(aDef.atk, tDef.def);
    let armor = target.armor - (target.armorShred || 0);
    const foeArmy = target.side === 'ally' ? lanePlayer.enemies : lanePlayer.clones;
    if (foeArmy.some(f => f.hp > 0 && f.traits.includes('aura_def') && Math.hypot(f.x - target.x, f.y - target.y) < 130)) {
      armor -= 3;
    }
    // Armor Pierce skill ignores 60% of positive armor!
    if (attacker.skillId === 'armor_pierce' && armor > 0) armor *= 0.4;
    armor = Math.max(-8, armor);

    const armorMult = armor >= 0
      ? 1 - (0.06 * armor) / (1 + 0.06 * armor)
      : 2 - Math.pow(0.94, -armor);

    const overtimeMult = this.timer < 75 ? (1 + (75 - this.timer) * 0.04) : 1.0;
    const isCrit = attacker.traits.includes('crit') && Math.random() < 0.25;
    let dmg = Math.max(1, Math.round(attacker.dmg * powerMult * overtimeMult * mult * armorMult * (isCrit ? 2.0 : 1.0)));

    // Energy Shield absorption!
    if ((target.shieldHp || 0) > 0) {
      const absorbed = Math.min(target.shieldHp, dmg);
      target.shieldHp -= absorbed;
      dmg -= absorbed;
      if (lanePlayer.isHuman && absorbed > 0 && lanePlayer.floatTexts.length < 26 && Math.random() < 0.4) {
        this._addFloat(lanePlayer, target.x, target.y - 16, `🛡️ 格挡`, '#fde047', false);
      }
    }

    target.hp -= dmg;
    target.hitFlash = 0.12;
    target.energy = Math.min(target.maxEnergy, (target.energy || 0) + 9);

    // Physical knockback jolt
    const kdx = target.x - attacker.x;
    const kdy = target.y - attacker.y;
    const kd = Math.max(1, Math.hypot(kdx, kdy));
    target.knockX = (kdx / kd) * (isUlt || isCrit || mult >= 2 ? 10 : 4.5);
    target.knockY = (kdy / kd) * (isUlt || isCrit || mult >= 2 ? 8 : 3.5);

    // === REACTIVE DEFENDER SKILLS (Triggered when target gets hit!) ===
    // 1. ❄️ 霜翼冰凰 / 寒霜晶卫 REACTIVE COUNTER-FREEZE ("对面来打的时候会冻住一下"!)
    if ((target.skillId === 'phoenix_freeze' || target.skillId === 'counter_freeze') && attacker.hp > 0) {
      const freezeDur = target.skillId === 'phoenix_freeze' ? 1.65 : 1.3;
      const froze = this._applySolidFreeze(lanePlayer, attacker, freezeDur);
      if (froze) {
        pushVfx(lanePlayer, { kind: 'ring', x: target.x, y: target.y, r: 52, color: '#a5f3fc', life: 0.32, maxLife: 0.32, lineWidth: 3 });
        pushVfx(lanePlayer, { kind: 'beam', x: target.x, y: target.y - 8, x2: attacker.x, y2: attacker.y - 6, color: '#bae6fd', life: 0.22, maxLife: 0.22 });
      }
    }

    // 2. 🌿 荆棘树卫 / 熔岩魔怪 THORNS REFLECT DAMAGE!
    if (target.traits.includes('thorns') && attacker.hp > 0 && kd < 95) {
      const refDmg = Math.max(3, Math.round(dmg * 0.25));
      attacker.hp -= refDmg;
      attacker.hitFlash = 0.08;
      if (target.skillId === 'lava_pool') attacker.burnTimer = Math.max(attacker.burnTimer, 1.5);
      pushVfx(lanePlayer, { kind: 'spark', x: attacker.x, y: attacker.y - 6, vx: -kdx * 0.5, vy: -45, color: target.school === 'fire' ? '#ff6b2b' : '#4ade80', r: 3.5, life: 0.25, maxLife: 0.25 });
    }

    // === ATTACKER ELEMENTAL STATUS EFFECTS ===
    if (school === 'ice') {
      target.slowTimer = Math.max(target.slowTimer, isUlt ? 3.2 : 2.1);
      if ((attacker.skillId === 'frost_spikes' || attacker.skillId === 'phoenix_freeze') && Math.random() < 0.32) {
        this._applySolidFreeze(lanePlayer, target, 1.15);
      }
    } else if (school === 'fire' || school === 'dragon') {
      target.burnTimer = Math.max(target.burnTimer, isUlt ? 3.0 : 2.0);
      if (attacker.skillId === 'burn_shred') {
        target.armorShred = Math.min(6, (target.armorShred || 0) + 1);
      }
    } else if (school === 'lightning') {
      target.shockTimer = Math.max(target.shockTimer, isUlt ? 1.6 : 0.85);
      if (isUlt && Math.random() < 0.45) target.stunTimer = Math.max(target.stunTimer, 0.75);
    } else if (school === 'fighter' && (isUlt || (attacker.traits.includes('stun') && Math.random() < 0.2))) {
      target.stunTimer = Math.max(target.stunTimer, 0.85);
    }

    if (!isUlt && !skipImpactFx) {
      spawnElementalImpact(lanePlayer, target.x, target.y - 6, school, isCrit || mult >= 2 ? 1.18 : 0.85);
      if (lanePlayer.isHuman) sfx.elementHit(school, false);
    }

    // Lifesteal for Vampire Mantis & Berserk Bear & Regen bruisers
    if ((attacker.skillId === 'leaf_vamp' || attacker.skillId === 'berserk_roar' || attacker.traits.includes('regen')) && attacker.hp > 0 && dmg > 0) {
      const ratio = attacker.skillId === 'leaf_vamp' ? 0.35 : 0.25;
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(dmg * ratio));
    }

    if (lanePlayer.floatTexts.length < 30 && dmg > 0) {
      if (mult >= 2.0 && (isUlt || Math.random() < 0.55)) {
        this._addFloat(lanePlayer, target.x, target.y - 16, `克制 -${dmg}!`, '#ffd98a', true);
      } else if (isCrit) {
        this._addFloat(lanePlayer, target.x, target.y - 16, `暴击 -${dmg}`, '#ff9f1c', true);
      } else if (isUlt || Math.random() < 0.32) {
        this._addFloat(lanePlayer, target.x, target.y - 10, `-${dmg}`, target.side === 'enemy' ? '#f5f8fc' : '#ff8c8c', isUlt);
      }
    }

    if (isAoe && !isUlt) {
      const targetArmy = target.side === 'ally' ? lanePlayer.clones : lanePlayer.enemies;
      for (const other of targetArmy) {
        if (other !== target && other.hp > 0 && Math.hypot(other.x - target.x, other.y - target.y) <= 68) {
          other.hp -= Math.round(Math.max(1, dmg) * 0.52);
          other.hitFlash = 0.08;
          if (school === 'ice') other.slowTimer = Math.max(other.slowTimer, 1.6);
          if (school === 'fire' || school === 'dragon') other.burnTimer = Math.max(other.burnTimer, 1.6);
          if (school === 'lightning') other.shockTimer = Math.max(other.shockTimer, 0.8);
        }
      }
    }
  }

  _cleanupDead(lanePlayer, myArmy, foes) {
    for (let i = myArmy.length - 1; i >= 0; i--) {
      const u = myArmy[i];
      if (u.hp > 0) continue;
      if (!u.leaked) {
        // Revive trait (Thorn Ent / Flame Phoenix / Verdant Lord!)
        if (u.traits.includes('revive') && !u.revived) {
          u.revived = true;
          u.hp = Math.round(u.maxHp * 0.68);
          u.freezeTimer = 0;
          u.stunTimer = 0;
          pushVfx(lanePlayer, { kind: 'pillar', x: u.x, y: u.y, color: '#7ef2a6', width: 32, life: 0.45, maxLife: 0.45 });
          pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 44, color: '#7ef2a6', life: 0.45, maxLife: 0.45, lineWidth: 3 });
          this._addFloat(lanePlayer, u.x, u.y - 18, '✦ 涅槃重生!', '#7ef2a6', true);
          continue;
        }
        // Self-Destruct Supernova on death (Volt Orb / Plasma Mine / Quake Colossus!)
        if (u.traits.includes('explode')) {
          const blastDmg = Math.round(u.maxHp * 0.48 + u.dmg * 4.5);
          const nearFoes = foes.filter(f => f.hp > 0 && Math.hypot(f.x - u.x, f.y - u.y) <= 116);
          pushVfx(lanePlayer, { kind: 'scorch', x: u.x, y: u.y + 8, r: 78, color: '#ff551a', life: 2.0, maxLife: 2.0 });
          pushVfx(lanePlayer, { kind: 'ground_crack', x: u.x, y: u.y + 8, r: 74, seed: Math.random() * 10, life: 1.9, maxLife: 1.9 });
          pushVfx(lanePlayer, { kind: 'fire_burst', x: u.x, y: u.y, r: 105, life: 0.5, maxLife: 0.5 });
          pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 118, color: '#ff6b35', life: 0.52, maxLife: 0.52, lineWidth: 5 });
          if (u.school === 'lightning') {
            spawnTeslaSpray(lanePlayer, u.x, u.y, nearFoes.slice(0, 6), 120, true);
          }
          this._spawnSparks(lanePlayer, u.x, u.y, '#ffe066', 14);
          if (lanePlayer.isHuman) {
            sfx.boom();
            if (this.cb.onShake) this.cb.onShake(10);
            this._addFloat(lanePlayer, u.x, u.y - 24, `💥 核爆 -${blastDmg}`, '#ff7847', true);
          }
          for (const f of nearFoes) {
            f.hp -= blastDmg;
            f.hitFlash = 0.16;
            f.stunTimer = Math.max(f.stunTimer, 0.85);
          }
        } else if ((u.freezeTimer || 0) > 0 || (u.slowTimer || 0) > 0) {
          spawnFreezeSnap(lanePlayer, u.x, u.y - 6, 1.2);
        } else if ((u.burnTimer || 0) > 0) {
          spawnElementalImpact(lanePlayer, u.x, u.y - 6, 'fire', 1.15);
        } else if (lanePlayer.vfx.length < 105) {
          const dEl = ELEMENTS[UNITS[u.typeId]?.def] || ELEMENTS.normal;
          pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 28, color: dEl.color, life: 0.28, maxLife: 0.28, lineWidth: 2 });
          this._spawnSparks(lanePlayer, u.x, u.y - 6, dEl.color, 5);
        }
      }
      myArmy.splice(i, 1);
    }
  }

  _endWaveBattle() {
    for (const p of this.players) {
      if (p.dead) continue;
      p.clones = [];
      p.enemies = [];
      p.projectiles = [];
      p.hazards = [];

      if (p.lives <= 0) {
        p.dead = true;
        p.owned = [];
        p.wilds = [];
        this._broadcast(`☠ 【${p.name}】生命归零，惨遭淘汰！(DEAD)`);
        continue;
      }

      for (const u of p.owned) u.hp = u.maxHp;

      while (p.pendingRelicUnits.length > 0) {
        const rid = p.pendingRelicUnits.shift();
        this._addOwnedUnit(p, rid, UNITS[rid]?.catchCost || 60);
      }

      const underCap = this.wave <= this.incomeCapWave;
      if (underCap) p.gold += this.config.income * this.wave;
      const interest = Math.floor((p.gold * this.interestPct) / 100);
      p.gold += interest;
      if (p.isHuman) this.totalInterestEarned += interest;

      this._spawnWildsForPlayer(p, 3, false);
    }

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

    this.wave++;
    this.phase = 'prep';
    this.timer = this.wavePrepSec;

    if (this.config.trade) this._rotateTradeZone();
    if (this.config.hunt) this._spawnRelicOrb();

    for (const p of this.players) {
      if (!p.isHuman && !p.dead) this._runAIPrep(p, false);
    }

    const incomeMsg = this.wave - 1 <= this.incomeCapWave
      ? `收入 +${this.config.income * (this.wave - 1)}G`
      : `已过${this.incomeCapWave}波停薪`;
    this._broadcast(`✔ 第 ${this.wave - 1} 波结算完成！${incomeMsg} · 野生区 +3 新灵兽 · 备战 ${this.wavePrepSec} 秒`);

    if (this.cb.onPhaseChange) this.cb.onPhaseChange('prep');
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  _runAIPrep(p, isOpening) {
    if (p.harvesters < 3 && p.gold >= 1600 && Math.random() < 0.4) {
      p.gold -= 500;
      p.harvesters++;
    }
    if (p.berry >= 600) {
      const el = p.finders[0] === 'random' ? ELEMENT_CYCLE[p.idx % 7] : p.finders[0];
      const tKey = ['hp', 'aspd', 'armor'][randInt(0, 2)];
      if (p.tech[el][tKey] < 4) {
        p.berry -= 600;
        p.tech[el][tKey]++;
      }
    }

    const targetCount = Math.min(26, isOpening ? randInt(7, 11) : Math.min(24, 7 + Math.floor(this.wave * 0.9)));
    let safety = 0;
    while (p.owned.length < targetCount && p.wilds.length > 0 && safety < 20) {
      safety++;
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

  _addFloat(player, x, y, text, color, big = false) {
    player.floatTexts.push({ x, y, text, color, big, life: big ? 1.15 : 0.8 });
  }

  _broadcast(msg) {
    if (this.cb.onBroadcast) this.cb.onBroadcast(msg);
  }
}
