// Core 10-Player Cyclic Clone Combat, Awakened Passives, PC 7-Slot Rotating MEGA Altar,
// Escalating Central Plaza Hexagram Bosses & Manual Mystic Egg Hunt Engine!
// 《暗渊灵契 · 遗迹决斗》 ABYSSAL PACT: RELIC DUEL

import {
  ELEMENTS,
  ELEMENT_CYCLE,
  MATCH_MEGA_COUNT,
  MEGA_ALTAR_POOL,
  MEGA_ALTAR_SLOTS,
  PLAZA_BOSS_ROSTER,
  RELIC_EXCLUSIVES,
  WILD_POOLS,
  LEGENDARIES,
  SURVIVAL_WAVES,
  UNITS,
  getTypeMultiplier,
} from '../data/creatures.js';
import {
  ZONES,
  PLAZA_STRIP_RECT,
  PLAZA_CORE_RECT,
  PLAZA_HEX_LOCAL,
  PLAZA_HEX_WORLD,
  PLAYER_BIOMES,
} from './world_layout.js';
import { sfx } from './audio.js';
import {
  resolveVisualSchool,
  SCHOOL_STYLE,
  pushVfx,
  spawnTeslaSpray,
  spawnFreezeSnap,
  spawnElementalImpact,
  spawnMegaBurst,
  stepVfxList,
} from './vfx.js';

const AI_RIVAL_NAMES = [
  '熔岩领主', '暗影猎手', '雷霆领主', '霜寒领主', '炎魔战神',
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
    const rawSeat = config.seat;
    const resolvedSeat = rawSeat === 'random'
      ? randInt(0, 9)
      : Math.max(0, Math.min(9, Number.isFinite(Number(rawSeat)) ? Math.floor(Number(rawSeat)) : 0));

    this.humanIdx = resolvedSeat;
    this.config = {
      mode: config.mode || 'duel',            // 'survival' | 'duel' | 'fast_duel'
      income: Number(config.income || 90),    // 70 | 90 | 120 | 160
      lives: Number(config.lives || 50),      // 30 | 50 | 80
      pace: config.pace || 'average',         // 'slow' | 'average' | 'fast' | 'super_fast'
      megaAltar: config.megaAltar !== false && config.trade !== false,
      hunt: config.hunt !== false,
      seat: resolvedSeat,                     // 0..9 player arena / biome seat
    };
    this.cb = callbacks;

    // Whole-game relaxed slow-burn pacing ("慢慢慢慢地打"):
    // Prep timers run in crisp real-time; combat runs at calm 0.66x cadence with 0.78x damage for watchable 15–30s battles!
    const paceMap = {
      slow:       { initPrep: 75, wavePrep: 45 },
      average:    { initPrep: 55, wavePrep: 35 },
      fast:       { initPrep: 35, wavePrep: 24 },
      super_fast: { initPrep: 22, wavePrep: 15 },
    };
    const pTiming = paceMap[this.config.pace] || paceMap.average;
    this.altarBonusSec = this.config.megaAltar ? 4 : 0;
    this.initPrepSec = pTiming.initPrep;
    this.wavePrepSec = pTiming.wavePrep + this.altarBonusSec;

    this.combatTimeScale = 0.62;
    this.combatDmgScale = 0.74;

    // Central Plaza Hexagram Boss invades ALL alive players' own arenas starting Wave 10!
    this.bossUnlockWave = 10;

    if (this.config.mode === 'fast_duel') {
      this.startGold = 460;
      this.startWilds = 18;
      this.incomeCapWave = 30;
      this.interestPct = 3;
    } else if (this.config.mode === 'duel') {
      this.startGold = 350;
      this.startWilds = 16;
      this.incomeCapWave = 50;
      this.interestPct = 5;
    } else {
      this.startGold = 400;
      this.startWilds = 18;
      this.incomeCapWave = 50;
      this.interestPct = 8;
    }

    this.wave = 1;
    this.phase = 'prep'; // 'prep' | 'battle' | 'gameover'
    this.timer = this.initPrepSec;
    this.speedMult = 1;
    this.autoMega = false; // Like WC3 -ta toggle: off by default so player enjoys spotting & clicking 7-pedestal MEGA!
    this.totalInterestEarned = 0;
    this.totalCaught = 0;
    this.totalMegas = 0;
    this.bossesSlain = 0;
    this.eggsFound = 0;
    this.goldReserve = 0;
    this._hudDirtyTimer = 0;

    // Dynamic Per-Match 8 MEGA Cores (freshly randomized every match!) + Full 7-Pedestal Rotation (ZERO empty pedestals!)
    this.matchMegaPool = [];
    this.matchMegaFamilies = new Set();
    this.megaOffers = [];
    this.restingMegaOffer = null;
    this._rollMatchMegaPool();

    // Hidden Mystic Egg Hunt (NO radar cheat, NO minimap spoiler — player zooms/pans across full world to find it!)
    this.mysticEgg = null;
    this.aiEggTimer = 0;

    // Central Plaza Hexagram Boss Source (manifested from Wave 10 onward, invading EVERY alive player's arena!)
    this.plazaBossTier = 0;
    this.plazaBoss = null; // Preview/manifestation data shown on Central Hexagram before & during Wave 10+ invasions
    this.bossInvasionPulse = 0;
    this.plazaEffects = {
      vfx: [],
      floatTexts: [],
    };

    this.players = [];
    for (let i = 0; i < 10; i++) {
      this.players.push(this._createPlayer(i));
    }

    if (this.config.megaAltar) this._rotateMegaAltar();
    if (this.config.hunt) this._spawnMysticEgg();

    for (const p of this.players) {
      if (!p.isHuman) this._runAIPrep(p, true);
    }

    const hb = this.human.biome;
    this._broadcast(
      `🔥 已降临 P${this.humanIdx + 1}【${hb.name}】！本局已随机抽取 8 只限定超进核心，7 座石台全满轮换，第10波起魔窟霸主来袭！`
    );
  }

  _createPlayer(idx) {
    const isHuman = idx === this.humanIdx;
    const aiPrefA = ELEMENT_CYCLE[(idx * 2) % 7];
    const aiPrefB = ELEMENT_CYCLE[(idx * 2 + 3) % 7];
    const p = {
      idx,
      name: isHuman ? '我方契约师' : AI_RIVAL_NAMES[idx],
      biome: PLAYER_BIOMES[idx],
      isHuman,
      dead: false,
      lives: this.config.lives,
      gold: this.startGold,
      hasLegendary: false,
      finders: isHuman ? ['random', 'random'] : [aiPrefA, aiPrefB],
      wilds: [],
      owned: [],
      clones: [],
      enemies: [],
      projectiles: [],
      hazards: [],
      vfx: [],
      floatTexts: [],
      pendingEggUnits: [],
      waveBountyEarned: 0,
      leakedThisWave: 0,
      cleanStreak: 0,
      waveStats: new Map(),
    };
    this._spawnWildsForPlayer(p, this.startWilds, isHuman);
    return p;
  }

  get human() { return this.players[this.humanIdx]; }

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
    if (Math.random() < 0.075 && LEGENDARIES.length > 0) {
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

  // Place wild creatures cleanly on tidy, non-overlapping anchored spots inside the stone floor (NO wall clipping!)
  _spawnWildsForPlayer(p, count, seedShowcase = false) {
    const maxWilds = 22;
    let guaranteed = [];
    if (seedShowcase) {
      // Seed 3 of THIS match's randomly rolled Lv.1 MEGA cores + balanced supporting troops so Wave 1 immediately feels exciting!
      const matchLv1Cores = this.matchMegaPool
        .filter(m => m.isLv1Core && UNITS[`${m.family}_1`])
        .map(m => `${m.family}_1`);
      const shuffledCores = [...matchLv1Cores].sort(() => Math.random() - 0.5).slice(0, 3);
      const supportStarters = ['cinder_fox_1', 'spark_lynx_1', 'war_bear_1', 'bloom_spirit_1', 'volt_orb_1'];
      guaranteed = [...new Set([...shuffledCores, ...supportStarters])].slice(0, 8);
    }

    // Precompute clean 6x4 grid strictly inside the playable Upper Wild Pen floor!
    const cols = 6;
    const rows = 4;
    const padX = 24;
    const padTop = 18;
    const padBot = 14;
    const minX = ZONES.wallLeft + padX;
    const maxX = ZONES.wallRight - padX;
    const minY = ZONES.wildTop + padTop;
    const maxY = ZONES.wildBottom - padBot;
    const spanX = maxX - minX;
    const spanY = maxY - minY;

    const findCleanSpot = () => {
      const candidates = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const sx = minX + ((c + (r % 2) * 0.25) / (cols - 0.5)) * spanX;
          const sy = minY + (r / Math.max(1, rows - 1)) * spanY;
          if (sx > maxX) continue;
          const occupied = p.wilds.some(w => Math.hypot(sx - w.x, sy - w.y) < 46);
          if (!occupied) candidates.push({ x: sx + rand(-5, 5), y: sy + rand(-4, 4) });
        }
      }
      if (candidates.length > 0) {
        return candidates[randInt(0, candidates.length - 1)];
      }
      let wx = rand(minX, maxX);
      let wy = rand(minY, maxY);
      for (let attempt = 0; attempt < 18; attempt++) {
        const nearOther = p.wilds.some(w => Math.hypot(wx - w.x, wy - w.y) < 42);
        if (!nearOther) break;
        wx = rand(minX, maxX);
        wy = rand(minY, maxY);
      }
      return { x: wx, y: wy };
    };

    for (let i = 0; i < count; i++) {
      if (p.wilds.length >= maxWilds) break;
      const fType = p.finders[i % 2];
      const typeId = i < guaranteed.length ? guaranteed[i] : this._pickWildIdForFinder(fType);
      const def = UNITS[typeId];
      if (!def) continue;

      const pos = findCleanSpot();
      p.wilds.push({
        uid: uid(),
        typeId,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        tapBounce: 0,
        hopBurst: 0,
        walkPhase: 0,
        isMoving: false,
        facing: pos.x < (ZONES.wallLeft + ZONES.wallRight) * 0.5 ? 1 : -1,
        hp: def.hp,
        maxHp: def.hp,
        animSeed: Math.random() * 10,
        hitFlash: 0,
      });
    }
  }

  // ==================== PER-MATCH RANDOM 8 MEGA POOL & FULL 7-PEDESTAL ROTATION ====================

  _rollMatchMegaPool() {
    const shuffle = arr => {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = randInt(0, i);
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    const chosen = [];
    const chosenFams = new Set();
    const shuffledEls = shuffle(ELEMENT_CYCLE);

    // 1. Pick 1 random MEGA candidate per each of the 7 elements (ensures >= 4-5 growable Lv.1 cores + 2-3 rare elites!)
    shuffledEls.forEach((elKey, idx) => {
      const byEl = MEGA_ALTAR_POOL.filter(c => c.el === elKey && !c.isRelic && !chosenFams.has(c.family));
      const lv1List = byEl.filter(c => c.isLv1Core);
      const eliteList = byEl.filter(c => !c.isLv1Core);
      let pickPool = byEl;
      if (idx < 4 && lv1List.length > 0) {
        pickPool = lv1List; // Guarantee at least 4 accessible Lv.1 growable MEGA cores every match!
      } else if (idx < 6 && eliteList.length > 0 && Math.random() < 0.65) {
        pickPool = eliteList; // Exciting mix of Mythic / Semi-Mythic aces!
      }
      if (pickPool.length > 0) {
        const pick = pickPool[randInt(0, pickPool.length - 1)];
        chosen.push(pick);
        chosenFams.add(pick.family);
      }
    });

    // 2. Pick the 8th wild-card MEGA core randomly from all remaining candidates (including hidden Egg Relics!)
    const remaining = shuffle(MEGA_ALTAR_POOL.filter(c => !chosenFams.has(c.family)));
    while (chosen.length < MATCH_MEGA_COUNT && remaining.length > 0) {
      const pick = remaining.pop();
      chosen.push(pick);
      chosenFams.add(pick.family);
    }

    this.matchMegaPool = chosen.slice(0, MATCH_MEGA_COUNT);
    this.matchMegaFamilies = new Set(this.matchMegaPool.map(c => c.family));
  }

  isFamilyMegaEligible(familyOrUnit) {
    if (!familyOrUnit) return false;
    const fam = typeof familyOrUnit === 'string'
      ? (UNITS[familyOrUnit]?.family || familyOrUnit)
      : (familyOrUnit.family || UNITS[familyOrUnit.typeId]?.family);
    return Boolean(fam && this.matchMegaFamilies.has(fam));
  }

  getMatchMegaDefForUnit(unitOrDef) {
    const def = typeof unitOrDef === 'string' ? UNITS[unitOrDef] : (unitOrDef?.typeId ? UNITS[unitOrDef.typeId] : unitOrDef);
    if (!def || !def.familyMegaId || !this.matchMegaFamilies.has(def.family)) return null;
    return UNITS[def.familyMegaId] || null;
  }

  // ALL 7 stone pedestals are ALWAYS FILLED (zero missing/empty slots!), rotating 7 out of THIS match's 8 random MEGA cores every wave!
  _rotateMegaAltar() {
    if (this.matchMegaPool.length === 0) this._rollMatchMegaPool();
    const prevRestFam = this.restingMegaOffer?.family || null;

    // Pick which 1 of the 8 rests this wave (avoiding resting the exact same core two waves in a row!)
    const restCandidates = this.matchMegaPool.filter(c => c.family !== prevRestFam);
    const restPick = (restCandidates.length > 0 ? restCandidates : this.matchMegaPool)[randInt(0, Math.max(0, (restCandidates.length || this.matchMegaPool.length) - 1))];
    const activeSeven = this.matchMegaPool.filter(c => c.family !== restPick.family).slice(0, 7);

    // Shuffle pedestal placement across all 7 stone plinths so every wave feels alive
    for (let i = activeSeven.length - 1; i > 0; i--) {
      const j = randInt(0, i);
      [activeSeven[i], activeSeven[j]] = [activeSeven[j], activeSeven[i]];
    }

    this.restingMegaOffer = restPick;
    this.megaOffers = activeSeven.map((c, slotIdx) => ({ slotIdx, ...c }));
  }

  // Check if a specific Lv.100 MAX unit matches one of THIS wave's 7 occupied MEGA pedestals (and player doesn't already own that MEGA!)
  getMegaOfferForUnit(unitOrTypeId, player = this.human) {
    if (!this.config.megaAltar) return null;
    const typeId = typeof unitOrTypeId === 'string' ? unitOrTypeId : unitOrTypeId?.typeId;
    if (!typeId) return null;
    const def = UNITS[typeId];
    if (!def || !this.matchMegaFamilies.has(def.family)) return null;
    const offer = this.megaOffers.find(o => o && o.needId === typeId) || null;
    if (!offer) return null;
    if (player && player.owned.some(u => u.typeId === offer.megaId)) return null;
    return offer;
  }

  findMaxedMatchForAltar(p, needId) {
    const needDef = UNITS[needId];
    if (!needDef || !needDef.megaId || !this.matchMegaFamilies.has(needDef.family)) return null;
    // Authentic Unique MEGA rule: each player can own at most 1 copy of each MEGA species
    if (p.owned.some(u => u.typeId === needDef.megaId)) return null;
    return p.owned.find(u => u.typeId === needId) || null;
  }

  // ==================== WAVE 10+ CENTRAL PLAZA HEXAGRAM BOSS INVASION ====================
  // Starting Wave 10, every wave manifests a gradually stronger Boss on the Central Plaza Hexagram,
  // starting approachable so players enjoy farming bounties & escalating into an epic late-game showdown!

  _preparePlazaBoss(tier) {
    const idx = Math.min(PLAZA_BOSS_ROSTER.length - 1, Math.max(0, tier - 1));
    const tpl = PLAZA_BOSS_ROSTER[idx];
    const overTiers = Math.max(0, tier - PLAZA_BOSS_ROSTER.length);
    const maxHp = Math.round(tpl.hp * Math.pow(1.24, overTiers));
    const dmg = Math.round(tpl.dmg * Math.pow(1.18, overTiers));
    const armor = tpl.armor + overTiers * 3;
    const goldReward = Math.round(tpl.goldReward * Math.pow(1.14, overTiers));
    const leakLives = Math.min(6, tpl.leakLives + Math.floor(overTiers / 2));

    this.plazaBossTier = tier;
    this.plazaBoss = {
      uid: uid(),
      tier,
      title: overTiers > 0 ? `第${tier}阶·${tpl.title}` : tpl.title,
      typeId: tpl.typeId,
      maxHp,
      hp: maxHp,
      dmg,
      armor,
      goldReward,
      leakLives,
      animSeed: tier * 1.9,
      isPlazaBoss: true,
      alive: true,
    };

    pushVfx(this.plazaEffects, { kind: 'pillar', x: PLAZA_HEX_WORLD.x, y: PLAZA_HEX_WORLD.y, color: '#ff4d6d', width: 68, life: 0.9, maxLife: 0.9 });
    pushVfx(this.plazaEffects, { kind: 'ring', x: PLAZA_HEX_WORLD.x, y: PLAZA_HEX_WORLD.y, r: 155, color: '#ff4d6d', life: 0.75, maxLife: 0.75, lineWidth: 4 });
    this._broadcast(`☠ 第${this.wave}波魔窟异动！中央法阵凝聚【${this.plazaBoss.title}】(HP ${maxHp.toLocaleString()} · 突防-${leakLives}命)，开波将杀入全体玩家战场！`);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  _spawnInvadingBossForPlayer(p, bossTpl) {
    const def = UNITS[bossTpl.typeId] || UNITS.inferno_wyrm_2;
    const sx = (ZONES.wallLeft + ZONES.wallRight) * 0.5;
    const sy = ZONES.enemySpawnBottom - 6;
    const actor = this._makeBattleActor(p, { typeId: bossTpl.typeId, x: sx, y: sy }, 'enemy');
    actor.maxHp = bossTpl.maxHp;
    actor.hp = bossTpl.maxHp;
    actor.shieldHp = Math.round(bossTpl.maxHp * 0.12);
    actor.dmg = bossTpl.dmg;
    actor.armor = bossTpl.armor;
    actor.speed = Math.max(46, Math.min(72, actor.speed * 0.78));
    actor.passiveTier = Math.min(3, 1 + Math.floor(bossTpl.tier / 2));
    actor.isPlazaBoss = true;
    actor.bossTier = bossTpl.tier;
    actor.title = bossTpl.title;
    actor.goldReward = bossTpl.goldReward;
    actor.leakLives = bossTpl.leakLives;
    actor.revived = true; // Single decisive boss health bar
    p.enemies.push(actor);
    pushVfx(p, { kind: 'pillar', x: sx, y: sy, color: '#ff3b5c', width: 54, life: 0.75, maxLife: 0.75 });
    pushVfx(p, { kind: 'ring', x: sx, y: sy, r: 84, color: '#ff3b5c', life: 0.6, maxLife: 0.6, lineWidth: 3.5 });
    return actor;
  }

  _updatePlazaEffects(dt) {
    if (this.bossInvasionPulse > 0) {
      this.bossInvasionPulse = Math.max(0, this.bossInvasionPulse - dt);
    }
    stepVfxList(this.plazaEffects.vfx, dt);
    for (let i = this.plazaEffects.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.plazaEffects.floatTexts[i];
      ft.y -= 24 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.plazaEffects.floatTexts.splice(i, 1);
    }
  }

  // ==================== MANUAL HIDDEN MYSTIC EGG HUNT (FULL SEAMLESS WORLD!) ====================

  _spawnMysticEgg() {
    const alive = this.players.filter(p => !p.dead);
    const inPlaza = Math.random() < 0.34 || alive.length === 0;
    if (inPlaza) {
      // Hide anywhere across the wide Central Plaza strip (left wing, core ruin edges, or right wing — avoiding Hexagram & 7 Pedestals!)
      const coreOffX = PLAZA_CORE_RECT.x - PLAZA_STRIP_RECT.x;
      const spots = [
        // Left ruin wing
        { x: 180, y: 180 }, { x: 420, y: 490 }, { x: 690, y: 210 }, { x: 820, y: 530 },
        // Core painted plaza ruins (edges/stairs/pillars)
        { x: coreOffX + 165, y: 165 }, { x: coreOffX + 190, y: 530 },
        { x: coreOffX + 640, y: 145 }, { x: coreOffX + 675, y: 545 },
        // Right ruin wing
        { x: PLAZA_STRIP_RECT.w - 780, y: 190 }, { x: PLAZA_STRIP_RECT.w - 520, y: 510 },
        { x: PLAZA_STRIP_RECT.w - 260, y: 210 }, { x: PLAZA_STRIP_RECT.w - 170, y: 520 },
      ];
      const sp = spots[randInt(0, spots.length - 1)];
      this.mysticEgg = {
        active: true,
        zone: 'plaza',
        x: Math.max(80, Math.min(PLAZA_STRIP_RECT.w - 80, sp.x + rand(-40, 40))),
        y: Math.max(80, Math.min(PLAZA_STRIP_RECT.h - 80, sp.y + rand(-30, 30))),
      };
    } else {
      const targetP = alive[randInt(0, alive.length - 1)];
      // Hide inside either the Wild Pen corners or Battle Courtyard corners of that player's biome arena!
      const inWild = Math.random() < 0.45;
      const ex = inWild
        ? rand(ZONES.wallLeft + 24, ZONES.wallRight - 24)
        : rand(ZONES.battleLeft + 24, ZONES.battleRight - 24);
      const ey = inWild
        ? rand(ZONES.wildTop + 18, ZONES.wildBottom - 16)
        : rand(ZONES.battleTop + 20, ZONES.battleBottom - 20);
      this.mysticEgg = {
        active: true,
        zone: `lane_${targetP.idx}`,
        x: ex,
        y: ey,
      };
    }
    // Fair generous window (68–102s) matching the relaxed pace so scanning all 10 biomes + Plaza feels super rewarding!
    this.aiEggTimer = rand(68, 102);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  claimMysticEggByHuman() {
    if (!this.mysticEgg || !this.mysticEgg.active) return false;
    const eggZone = this.mysticEgg.zone;
    const eggX = this.mysticEgg.x;
    const eggY = this.mysticEgg.y;
    this.mysticEgg.active = false;
    this.eggsFound++;
    sfx.relicOrb();

    const p = this.human;
    const r = randInt(1, 100);
    let rewardUnitId = null;
    if (r <= 8) rewardUnitId = RELIC_EXCLUSIVES[2];       // 星界魔神!
    else if (r <= 18) rewardUnitId = RELIC_EXCLUSIVES[0]; // 蚀骨魔花
    else if (r <= 28) rewardUnitId = RELIC_EXCLUSIVES[1]; // 裂核晶偶
    else if (r <= 68) {
      const el = ELEMENT_CYCLE[randInt(0, 6)];
      rewardUnitId = pickWeighted(WILD_POOLS[el]);
    }

    const fxTarget = eggZone === 'plaza'
      ? this.plazaEffects
      : (this.players[parseInt(eggZone.replace('lane_', ''), 10)] || p);
    const fxX = eggZone === 'plaza' ? PLAZA_STRIP_RECT.x + eggX : eggX;
    const fxY = eggZone === 'plaza' ? PLAZA_STRIP_RECT.y + eggY : eggY;
    pushVfx(fxTarget, { kind: 'ring', x: fxX, y: fxY, r: 62, color: '#ffe066', life: 0.55, maxLife: 0.55, lineWidth: 3.5 });

    if (rewardUnitId && UNITS[rewardUnitId]) {
      const def = UNITS[rewardUnitId];
      if (this.phase === 'battle') {
        p.pendingEggUnits.push(rewardUnitId);
        this._broadcast(`🥚 眼力惊人！你亲手找到了神秘灵蛋，孵出【${def.name}】（本波结束后入列）！`);
      } else {
        const u = this._addOwnedUnit(p, rewardUnitId, def.catchCost);
        this._addFloat(p, u.x, u.y - 22, `🥚 孵出 ${def.name}!`, '#ffe066', true);
        this._broadcast(`🥚 眼力惊人！你亲手找到了神秘灵蛋，直接孵出【${def.name}】！`);
      }
    } else {
      const goldGain = Math.max(150, randInt(1, 20 * this.wave) + 260);
      p.gold += goldGain;
      this._addFloat(fxTarget, fxX, fxY - 18, `🥚 +${goldGain}G!`, '#ffe066', true);
      this._broadcast(`🥚 眼力惊人！你亲手找到了神秘灵蛋，获得 ${goldGain} 额外金币！`);
    }
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  // ==================== HUMAN PLAYER ACTIONS ====================

  pokeWild(wildUid) {
    const w = this.human.wilds.find(x => x.uid === wildUid);
    if (w) w.tapBounce = 0.36;
  }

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
    const pickY = () => {
      if (def.row === 'front') return rand(ZONES.rowFront.y1, ZONES.rowFront.y2);
      if (def.row === 'back')  return rand(ZONES.rowBack.y1, ZONES.rowBack.y2);
      return rand(ZONES.rowMid.y1, ZONES.rowMid.y2);
    };
    let ux = rand(ZONES.battleLeft + 34, ZONES.battleRight - 34);
    let uy = pickY();
    for (let attempt = 0; attempt < 12; attempt++) {
      if (!p.owned.some(o => Math.hypot(o.x - ux, o.y - uy) < 40)) break;
      ux = rand(ZONES.battleLeft + 34, ZONES.battleRight - 34);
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
      walkPhase: Math.random() * 6.28,
      idleHopTimer: rand(1.8, 4.8),
      hopBurst: 0,
      justEvolvedTimer: 0.45,
      facing: Math.random() < 0.5 ? 1 : -1,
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
    if (!nextDef || nextDef.isMega) return false;
    if (p.gold < nextDef.cost) {
      if (!silent) {
        sfx.catchFail();
        this._addFloat(p, u.x, u.y - 16, '金币不足!', '#ffd166', true);
      }
      return false;
    }

    const awakenedPassive = curDef.passiveTier === 0 && nextDef.passiveTier >= 1;
    p.gold -= nextDef.cost;
    u.invested += nextDef.cost;
    u.typeId = nextTypeId;
    u.maxHp = this._calcMaxHp(p, nextDef);
    u.hp = u.maxHp;
    u.justEvolvedTimer = 0.85;

    if (!silent) sfx.evolve();
    pushVfx(p, { kind: 'pillar', x: u.x, y: u.y, color: nextDef.isMaxNormal ? '#ff9f43' : '#ffd98a', life: 0.55, maxLife: 0.55 });
    pushVfx(p, { kind: 'ring', x: u.x, y: u.y, r: 54, color: nextDef.isMaxNormal ? '#ff9f43' : '#ffd98a', life: 0.48, maxLife: 0.48, lineWidth: 3 });
    this._spawnSparks(p, u.x, u.y - 10, '#ffe082', 8);

    if (awakenedPassive) {
      this._addFloat(p, u.x, u.y - 28, `${nextDef.passiveIcon} 觉醒被动：${nextDef.passiveName}!`, '#ff9f43', true);
      if (!silent) {
        this._broadcast(`${nextDef.passiveIcon} 【${nextDef.name} Lv.${nextDef.lvl}】被动觉醒【${nextDef.passiveName}】— ${nextDef.passiveShort}！`);
      }
    } else if (nextDef.isMaxNormal) {
      if (nextDef.megaId && this.isFamilyMegaEligible(nextDef.family)) {
        const activeOffer = this.getMegaOfferForUnit(nextDef.id);
        if (activeOffer) {
          this._addFloat(p, u.x, u.y - 28, `★ 满级且本波石台已上阵!`, '#ffe066', true);
          if (!silent) {
            this._broadcast(`★ 幸运命中！本波超进石台正展示【${activeOffer.megaName}】，快点击立即超级进化！`);
          }
        } else {
          this._addFloat(p, u.x, u.y - 28, `★ Lv.100 满级！下波轮换上台`, '#ffe082', true);
          if (!silent) {
            this._broadcast(`★ 【${nextDef.name}】已升至 Lv.100 满级（本局8大超进之一）！下波轮换上石台即可免费超进！`);
          }
        }
      } else {
        this._addFloat(p, u.x, u.y - 28, `★ Lv.100 满级兵种`, '#93c5fd', true);
        if (!silent) {
          this._broadcast(`★ 【${nextDef.name}】已达满级 Lv.100（本局非超进核心 · 战术主力）！`);
        }
      }
    } else {
      this._addFloat(p, u.x, u.y - 24, `✦ 晋升 ${nextDef.name} Lv.${nextDef.lvl}!`, '#ffe082', true);
    }

    if (!silent && this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  // STRICT DOUBLE-GATED MEGA EVOLUTION:
  // Gate 0: Unit's family MUST be one of THIS MATCH'S randomly rolled 8 MEGA cores!
  // Gate 1: Unit MUST be leveled to Lv.100 MAX (isMaxNormal === true)
  // Gate 2: Unit MUST match one of THIS WAVE'S 7 occupied Central Plaza MEGA Pedestals!
  megaEvolveOwned(unitUid) {
    const p = this.human;
    const u = p.owned.find(o => o.uid === unitUid);
    if (!u) return { ok: false, reason: '未找到该灵兽' };
    if (this.phase === 'battle') {
      sfx.catchFail();
      return { ok: false, reason: '交战中无法进行超级进化' };
    }
    const curDef = UNITS[u.typeId];
    if (!curDef) return { ok: false, reason: '数据异常' };
    if (curDef.isMega) {
      return { ok: false, reason: '已完成 MEGA 超级进化' };
    }
    if (!curDef.familyMegaId || !this.isFamilyMegaEligible(curDef.family)) {
      sfx.catchFail();
      const msg = `【${curDef.name}】未入选本局随机 8 大超进核心（本局最高 Lv.100）`;
      this._broadcast(msg);
      return { ok: false, reason: msg };
    }
    if (!curDef.isMaxNormal || !curDef.megaId) {
      const maxDef = UNITS[curDef.familyMaxId];
      sfx.catchFail();
      this._addFloat(p, u.x, u.y - 22, '需先升满 Lv.100!', '#ff8585', true);
      const msg = `需先将【${curDef.name}】升满至【${maxDef ? maxDef.name : '满级'} Lv.100】，且命中中央广场本波 7 座石台才可超级进化！`;
      this._broadcast(msg);
      return { ok: false, reason: msg };
    }

    if (!this.config.megaAltar) {
      sfx.catchFail();
      return { ok: false, reason: '本局未开启超进祭坛' };
    }

    const expectedMega = UNITS[curDef.megaId];
    if (expectedMega && p.owned.some(o => o.typeId === expectedMega.id)) {
      sfx.catchFail();
      const msg = `每种 MEGA 王牌限持有 1 只（你已拥有【${expectedMega.name}】），请培养本局其他超进核心！`;
      this._broadcast(msg);
      return { ok: false, reason: msg };
    }

    const offer = this.getMegaOfferForUnit(curDef.id);
    if (!offer) {
      sfx.catchFail();
      this._addFloat(p, u.x, u.y - 22, '本波轮休 · 下波上台!', '#f5c451', true);
      const msg = `【${curDef.name}】是本局8大超进核心，但本波正好轮休！下一波必定重新登上中央广场 7 座石台！`;
      this._broadcast(msg);
      return { ok: false, reason: msg };
    }

    const megaDef = UNITS[offer.megaId];
    if (!megaDef) return { ok: false, reason: '无超级进化形态' };

    u.typeId = megaDef.id;
    u.invested = Math.max(u.invested, megaDef.cost);
    u.maxHp = this._calcMaxHp(p, megaDef);
    u.hp = u.maxHp;
    u.justEvolvedTimer = 1.35;
    this.totalMegas++;

    sfx.megaEvolve();
    spawnMegaBurst(p, u.x, u.y);
    if (this.cb.onShake) this.cb.onShake(10);
    this._addFloat(p, u.x, u.y - 34, `★ 超级进化 ${megaDef.name}!`, '#ffea75', true);
    this._broadcast(`★ 祭坛共鸣！满级【${curDef.name}】命中本波石台，成功超级进化为【${megaDef.name} Lv.120】！！`);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return { ok: true, unit: u, megaDef };
  }

  executeMegaAltarSlot(slotIdx) {
    if (!this.config.megaAltar) return { ok: false, reason: '本局未开启超进祭坛' };
    const offer = this.megaOffers[slotIdx];
    if (!offer) {
      sfx.click();
      return { ok: false, reason: '无效祭坛位' };
    }
    if (this.phase === 'battle') {
      sfx.catchFail();
      this._broadcast('请等待本波交战结束后在备战期进行超级进化！');
      return { ok: false, reason: '交战中无法超进' };
    }
    const match = this.findMaxedMatchForAltar(this.human, offer.needId);
    if (!match) {
      sfx.catchFail();
      this._broadcast(`需持有满级【${offer.needName} Lv.100】才能在本石台超级进化为【${offer.megaName}】！`);
      return { ok: false, reason: `未持有满级 ${offer.needName}` };
    }
    return this.megaEvolveOwned(match.uid);
  }

  evolveOwnedMax(unitUid, respectReserve = false) {
    const p = this.human;
    const u = p.owned.find(o => o.uid === unitUid);
    if (!u || this.phase === 'battle') return 0;
    const floor = respectReserve ? this.goldReserve : 0;
    let steps = 0;
    while (steps < 10) {
      const d = UNITS[u.typeId];
      const nid = d?.next?.[0];
      const nd = nid ? UNITS[nid] : null;
      if (!nd || nd.isMega || p.gold - nd.cost < floor) break;
      if (!this.evolveOwned(u.uid, nid, true)) break;
      steps++;
    }
    if (steps > 0) {
      sfx.evolve();
      const finalDef = UNITS[u.typeId];
      if (finalDef?.isMaxNormal) {
        if (finalDef.megaId && this.isFamilyMegaEligible(finalDef.family)) {
          const offer = this.getMegaOfferForUnit(finalDef.id);
          this._broadcast(
            offer
              ? `★ 【${finalDef.name}】直冲满级且命中本波石台！快点击立即超级进化为【${offer.megaName}】！`
              : `★ 【${finalDef.name}】已直冲 Lv.100 满级！本波正好轮休，下波上台即可免费超进！`
          );
        } else {
          this._broadcast(`★ 【${finalDef.name}】已直冲 Lv.100 满级（本局战术主力 MAX）！`);
        }
      }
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
      this._broadcast(`✦ 批量进阶：${count} 只灵兽晋升为【${nd.name} Lv.${nd.lvl}】${nd.passiveTier === 1 ? `（觉醒 ${nd.passiveIcon}${nd.passiveName}！）` : ''}！`);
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
          if (!nd || nd.isMega || p.gold - nd.cost < floor) return null;
          // Prioritize units whose family is on THIS wave's awakened MEGA pedestals!
          const onAltar = this.megaOffers.some(o => o && o.needId === d.familyMaxId) ? 2500 : 0;
          const carryScore = onAltar + (d.legendary ? 10000 : 0) + (d.passiveId === 'global_burn' ? 800 : 0) + d.lvl * 50 + d.dps;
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
      const megaReadyCount = p.owned.filter(u => Boolean(this.getMegaOfferForUnit(u.typeId))).length;
      this._broadcast(
        `✦ 【${label}】连升 ${upgraded} 次！${megaReadyCount > 0 ? ` 🌟 有 ${megaReadyCount} 只满级灵兽命中本波祭坛可立即超进！` : ''}`
      );
      if (this.cb.onHudDirty) this.cb.onHudDirty();
    } else {
      sfx.catchFail();
      this._broadcast(floor > 0 ? `扣除 ${floor}G 留息后暂无可升级灵兽` : '当前金币不足以进阶（已满级请去🌟超进祭坛查看刷新）');
    }
    return upgraded;
  }

  _tidyFormationQuiet(p) {
    if (p.owned.length === 0) return;
    const front = [], mid = [], back = [];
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
      const perRow = Math.min(11, Math.max(4, Math.ceil(Math.sqrt(arr.length * 2.5))));
      const rows = Math.ceil(arr.length / perRow);
      const spanX = ZONES.battleRight - ZONES.battleLeft - 82;
      for (let i = 0; i < arr.length; i++) {
        const r = Math.floor(i / perRow);
        const c = i % perRow;
        const rowCount = Math.min(perRow, arr.length - r * perRow);
        const fracX = rowCount === 1 ? 0.5 : c / (rowCount - 1);
        const fracY = rows === 1 ? 0.5 : r / (rows - 1);
        arr[i].x = ZONES.battleLeft + 41 + fracX * spanX;
        arr[i].y = yStart + fracY * (yEnd - yStart);
      }
    };

    placeBand(front, ZONES.rowFront.y1, ZONES.rowFront.y2);
    placeBand(mid, ZONES.rowMid.y1, ZONES.rowMid.y2);
    placeBand(back, ZONES.rowBack.y1, ZONES.rowBack.y2);
    return { front: front.length, mid: mid.length, back: back.length };
  }

  autoArrangeFormation() {
    if (this.phase === 'battle') return;
    const p = this.human;
    if (p.owned.length === 0) return;
    const counts = this._tidyFormationQuiet(p);
    sfx.click();
    for (const u of p.owned) {
      pushVfx(p, { kind: 'ring', x: u.x, y: u.y, r: 24, color: '#72efdd', life: 0.28, maxLife: 0.28, lineWidth: 1.6 });
    }
    this._broadcast(`⚔ 智能三排布阵：前排 ${counts.front} · 中排 ${counts.mid} · 后排 ${counts.back}`);
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  getThreatSummary() {
    if (this.config.mode === 'survival') {
      const id = SURVIVAL_WAVES[Math.min(SURVIVAL_WAVES.length - 1, this.wave - 1)] || 'ember_hound_1';
      const d = UNITS[id];
      return d ? [{ el: d.def, count: Math.min(34, 12 + Math.floor(this.wave * 1.3)) }] : [];
    }
    const leftP = this.players[this.getLeftNeighborIdx(this.humanIdx)];
    if (!leftP || leftP.idx === this.humanIdx) return [];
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

  sellOwned(unitUid) {
    const p = this.human;
    const idx = p.owned.findIndex(o => o.uid === unitUid);
    if (idx < 0) return false;
    const u = p.owned[idx];
    const def = UNITS[u.typeId];
    p.owned.splice(idx, 1);
    const gain = Math.max(8, Math.floor(u.invested * 0.85));
    p.gold += gain;
    this._addFloat(p, u.x, u.y - 14, `+${gain} 金币`, '#f2cf7c', true);
    if (def.legendary) {
      p.hasLegendary = p.owned.some(o => UNITS[o.typeId]?.legendary);
    }
    sfx.sell();
    if (this.cb.onHudDirty) this.cb.onHudDirty();
    return true;
  }

  skipPrep() {
    if (this.phase === 'prep') {
      if (this.timer > 3 && this.human.owned.length > 0) {
        const bonus = Math.min(55, Math.round(this.timer * 0.9));
        this.human.gold += bonus;
        this._addFloat(this.human, (ZONES.battleLeft + ZONES.battleRight) * 0.5, ZONES.battleTop + 26, `⚡ 提前开波 +${bonus}G`, '#ffe082', true);
        sfx.coin();
      }
      this.timer = 0.05;
    }
  }

  // ==================== STAT CALCULATIONS ====================

  _calcMaxHp(p, def) {
    return def.hp;
  }

  _calcArmor(p, def) {
    return def.armor;
  }

  _calcMoveSpeed(p, def) {
    return Math.max(32, Math.min(118, def.speed * 0.23));
  }

  _calcAttackRange(def) {
    return Math.max(34, Math.min(212, def.range * 0.34));
  }

  _calcAttackCooldown(p, def, auraBonus, berserkBonus = 0, frenzyBonus = 0) {
    return Math.max(0.24, def.cd / (1 + auraBonus + berserkBonus + frenzyBonus));
  }

  // ==================== MAIN SIMULATION TICK ====================

  update(rawDt) {
    if (this.phase === 'gameover') return;
    const dt = Math.min(0.06, rawDt) * this.speedMult;
    const simDt = this.phase === 'battle' ? dt * this.combatTimeScale : dt;

    for (const p of this.players) {
      if (p.dead) continue;

      // Stationary wilds in Upper Pen (zero wandering / zero clutter — only playful tap bounce!)
      for (const w of p.wilds) {
        if (w.tapBounce > 0) w.tapBounce = Math.max(0, w.tapBounce - dt);
        if (w.hopBurst > 0) w.hopBurst = Math.max(0, w.hopBurst - dt);
      }

      if (this.phase === 'prep') {
        for (const u of p.owned) {
          if (u.justEvolvedTimer > 0) u.justEvolvedTimer = Math.max(0, u.justEvolvedTimer - dt);
          if (u.hopBurst > 0) u.hopBurst = Math.max(0, u.hopBurst - dt);
        }
      }

      stepVfxList(p.vfx, simDt);
      for (let i = p.floatTexts.length - 1; i >= 0; i--) {
        const ft = p.floatTexts[i];
        ft.y -= 20 * simDt;
        ft.life -= simDt;
        if (ft.life <= 0) p.floatTexts.splice(i, 1);
      }
    }

    // Update Central Plaza Hexagram & Egg effects
    this._updatePlazaEffects(simDt);

    // AI competition for the hidden Mystic Egg (manual search race!)
    if (this.config.hunt && this.mysticEgg && this.mysticEgg.active) {
      this.aiEggTimer -= dt;
      if (this.aiEggTimer <= 0) {
        const aliveAIs = this.players.filter(p => !p.isHuman && !p.dead);
        if (aliveAIs.length > 0) {
          const winner = aliveAIs[randInt(0, aliveAIs.length - 1)];
          this.mysticEgg.active = false;
          winner.gold += 140 + this.wave * 12;
          this._broadcast(`🥚 【${winner.name}】抢先在全图找到了本回合的神秘灵蛋！`);
          if (this.cb.onHudDirty) this.cb.onHudDirty();
        }
      }
    }

    if (this.phase === 'prep') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this._startWaveBattle();
      }
    } else if (this.phase === 'battle') {
      this.timer -= simDt;
      this._updateCombat(simDt);
      this._hudDirtyTimer += rawDt;
      if (this._hudDirtyTimer >= 0.45) {
        this._hudDirtyTimer = 0;
        if (this.cb.onHudDirty) this.cb.onHudDirty(true);
      }
      const anyEnemiesLeft = this.players.some(p => !p.dead && p.enemies.length > 0);
      if (!anyEnemiesLeft || this.timer <= 0) {
        this._endWaveBattle();
      }
    }
  }

  // ==================== WAVE START / CLONE BATTLE / WAVE END ====================

  _startWaveBattle() {
    this.phase = 'battle';
    this.timer = 95;
    sfx.waveHorn();

    // Auto-MEGA Evolution (-ta style) ONLY if enabled AND unit is Lv.100 MAX matching this wave's awakened pedestals!
    if (this.config.megaAltar && this.autoMega) {
      for (let s = 0; s < this.megaOffers.length; s++) {
        const offer = this.megaOffers[s];
        if (!offer) continue;
        const m = this.findMaxedMatchForAltar(this.human, offer.needId);
        if (m) this.megaEvolveOwned(m.uid);
      }
    }

    for (const p of this.players) {
      if (p.dead) continue;
      p.clones = p.owned.map(u => this._makeBattleActor(p, u, 'ally'));
      p.enemies = [];
      p.projectiles = [];
      p.hazards = [];
      p.waveBountyEarned = 0;
      p.leakedThisWave = 0;
      p.waveStats = new Map();
    }

    if (this.config.mode === 'survival') {
      const waveIdx = Math.min(SURVIVAL_WAVES.length - 1, this.wave - 1);
      const baseTypeId = SURVIVAL_WAVES[waveIdx] || 'ember_hound_1';
      const baseDef = UNITS[baseTypeId] || UNITS.ember_hound_1;
      const packCount = Math.min(30, 10 + Math.floor(this.wave * 1.15));
      const scaleMult = 1 + (this.wave - 1) * 0.19;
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
          enemy.dmg = Math.round(baseDef.dmg * (1 + (this.wave - 1) * 0.14));
          p.enemies.push(enemy);
        }
      }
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
    }

    // WAVE 10+ ESCALATING CENTRAL PLAZA BOSS INVASION!
    // Every single wave from Wave 10 onward, the Central Hexagram Boss invades EVERY alive player's own battlefield!
    if (this.wave >= this.bossUnlockWave) {
      const targetTier = this.wave - this.bossUnlockWave + 1;
      if (!this.plazaBoss || this.plazaBoss.tier !== targetTier) {
        this._preparePlazaBoss(targetTier);
      }
      const b = this.plazaBoss;
      this.bossInvasionPulse = 2.4;
      pushVfx(this.plazaEffects, { kind: 'pillar', x: PLAZA_HEX_WORLD.x, y: PLAZA_HEX_WORLD.y, color: '#ff3b5c', width: 78, life: 0.95, maxLife: 0.95 });
      pushVfx(this.plazaEffects, { kind: 'ring', x: PLAZA_HEX_WORLD.x, y: PLAZA_HEX_WORLD.y, r: 210, color: '#ff3b5c', life: 0.8, maxLife: 0.8, lineWidth: 5 });
      for (const p of this.players) {
        if (p.dead) continue;
        this._spawnInvadingBossForPlayer(p, b);
      }
      if (this.cb.onShake) this.cb.onShake(8);
      sfx.bossWarning();
      this._broadcast(`☠ 第${this.wave}波魔窟降临！中央法阵【${b.title}】(HP ${b.maxHp.toLocaleString()}) 杀入全部存活玩家战场，突防扣 ${b.leakLives} 命！`);
    } else if (this.config.mode === 'survival') {
      const waveIdx = Math.min(SURVIVAL_WAVES.length - 1, this.wave - 1);
      const baseDef = UNITS[SURVIVAL_WAVES[waveIdx]] || UNITS.ember_hound_1;
      this._broadcast(`⚔ 第 ${this.wave} 波来袭！【${baseDef.name} Lv.${baseDef.lvl}】蜂拥进攻！`);
    } else {
      const leftP = this.players[this.getLeftNeighborIdx(this.humanIdx)];
      this._broadcast(`⚔ 第 ${this.wave} 波开战！【${leftP.name}】派出 ${this.human.enemies.length} 只镜像军团进攻！`);
    }

    if (this.cb.onPhaseChange) this.cb.onPhaseChange('battle');
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  _makeBattleActor(ownerPlayer, src, side) {
    const def = UNITS[src.typeId];
    const maxHp = this._calcMaxHp(ownerPlayer, def);
    const startShield = (def.skillId === 'iron_wall' || (def.isMega && def.passiveId === 'quake_aftershock'))
      ? Math.round(maxHp * 0.28)
      : 0;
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
      atkTimer: rand(0.05, 0.28),
      energy: randInt(15, 45),
      maxEnergy: 100,
      school: resolveVisualSchool(def),
      skillId: def.skillId,
      passiveId: def.passiveId,
      passiveTier: def.passiveTier || 0,
      passiveTimer: def.passiveId === 'team_haste_burst' ? rand(1.6, 2.8) : rand(0.35, 0.85),
      passiveFlash: 0,
      frenzyTimer: 0,
      teamHasteTimer: 0,
      teamHasteBonus: 0,
      poisonStacks: 0,
      poisonTick: 0.7,
      lastAttacker: null,
      freezeTimer: 0,
      freezeImmunity: 0,
      stunTimer: 0,
      slowTimer: 0,
      burnTimer: 0,
      shockTimer: 0,
      hitFlash: 0,
      attackSwing: 0,
      lungeX: 0,
      lungeY: 0,
      knockX: 0,
      knockY: 0,
      walkPhase: Math.random() * 6.28,
      isMoving: false,
      facing: side === 'enemy' ? -1 : 1,
      castAnim: 0,
      revived: false,
      animSeed: Math.random() * 10,
      traits: def.traits || [],
    };
  }

  _recordDamage(lanePlayer, attacker, amount) {
    if (!lanePlayer.isHuman || !attacker || attacker.side !== 'ally' || amount <= 0) return;
    const def = UNITS[attacker.typeId];
    if (!def) return;
    const cur = lanePlayer.waveStats.get(def.name) || { dmg: 0, kills: 0 };
    cur.dmg += Math.round(amount);
    lanePlayer.waveStats.set(def.name, cur);
  }

  _recordKill(lanePlayer, killer) {
    if (!lanePlayer.isHuman || !killer || killer.side !== 'ally') return;
    const def = UNITS[killer.typeId];
    if (!def) return;
    const cur = lanePlayer.waveStats.get(def.name) || { dmg: 0, kills: 0 };
    cur.kills += 1;
    lanePlayer.waveStats.set(def.name, cur);
  }

  _updateCombat(dt) {
    const humanDone = this.human.dead || this.human.enemies.length === 0;
    this._aiSimAccum = (this._aiSimAccum || 0) + dt;
    const runAiStep = this._aiSimAccum >= 0.032;
    const aiDt = runAiStep ? this._aiSimAccum : 0;
    if (runAiStep) this._aiSimAccum = 0;

    for (const p of this.players) {
      if (p.dead) continue;
      if (!p.isHuman && !runAiStep) continue;
      const baseDt = p.isHuman ? dt : aiDt;
      const laneDt = (!p.isHuman && humanDone) ? Math.min(0.11, baseDt * 2.2) : Math.min(0.08, baseDt);

      for (let i = p.hazards.length - 1; i >= 0; i--) {
        const hz = p.hazards[i];
        hz.life -= laneDt;
        hz.tick -= laneDt;
        if (hz.tick <= 0) {
          hz.tick = 0.48;
          const victims = hz.side === 'ally' ? p.enemies : p.clones;
          for (const v of victims) {
            if (v.hp <= 0) continue;
            if (Math.hypot(v.x - hz.x, v.y - hz.y) <= hz.r) {
              v.hp -= hz.dps;
              v.hitFlash = 0.06;
              if (hz.source) {
                v.lastAttacker = hz.source;
                this._recordDamage(p, hz.source, hz.dps);
              }
              if (hz.kind === 'lava') v.burnTimer = Math.max(v.burnTimer, 1.6);
              if (hz.kind === 'venom') {
                v.armorShred = Math.min(8, (v.armorShred || 0) + 1);
                v.poisonStacks = Math.min(5, (v.poisonStacks || 0) + 1);
              }
            }
          }
        }
        if (hz.life <= 0) p.hazards.splice(i, 1);
      }

      for (let i = p.projectiles.length - 1; i >= 0; i--) {
        const pr = p.projectiles[i];
        pr.x += pr.vx * laneDt;
        pr.y += pr.vy * laneDt;
        pr.life -= laneDt;
        if (pr.school === 'fire' && Math.random() < 0.35) {
          pushVfx(p, { kind: 'flame_puff', x: pr.x, y: pr.y, vx: 0, vy: -18, r: 4, life: 0.2, maxLife: 0.2 });
        } else if (pr.school === 'ice' && Math.random() < 0.35) {
          pushVfx(p, { kind: 'ice_shard', x: pr.x, y: pr.y, vx: (Math.random() - 0.5) * 20, vy: 10, rot: Math.random() * 3, r: 3.5, life: 0.22, maxLife: 0.22 });
        }
        const target = pr.target;
        const hit = target && target.hp > 0 && Math.hypot(pr.x - target.x, pr.y - target.y) <= 22;
        if (hit || pr.life <= 0) {
          if (target && target.hp > 0) {
            this._applyHit(p, pr.attacker, target, pr.aoe, pr.isUlt, pr.powerMult || 1.0);
          }
          p.projectiles.splice(i, 1);
        }
      }

      this._stepArmy(p, p.clones, p.enemies, laneDt, 'ally', false);
      this._stepArmy(p, p.enemies, p.clones, laneDt, 'enemy', false);

      this._cleanupDead(p, p.clones, p.enemies, 'ally');
      this._cleanupDead(p, p.enemies, p.clones, 'enemy');
    }
  }

  _stepArmy(lanePlayer, myArmy, foes, dt, side, isPlazaRaid = false) {
    for (const u of myArmy) {
      if (u.hp <= 0) continue;
      if (u.hitFlash > 0) u.hitFlash -= dt;
      if (u.castAnim > 0) u.castAnim = Math.max(0, u.castAnim - dt);
      if (u.attackSwing > 0) u.attackSwing = Math.max(0, u.attackSwing - dt * 3.8);
      if (u.passiveFlash > 0) u.passiveFlash = Math.max(0, u.passiveFlash - dt * 2.2);
      if (u.frenzyTimer > 0) u.frenzyTimer = Math.max(0, u.frenzyTimer - dt);
      if (u.teamHasteTimer > 0) {
        u.teamHasteTimer = Math.max(0, u.teamHasteTimer - dt);
        if (u.teamHasteTimer <= 0) u.teamHasteBonus = 0;
      }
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
        u.hp -= Math.max(2, u.maxHp * (u.isPlazaBoss ? 0.012 : 0.03) * dt);
      }

      if (u.poisonStacks > 0) {
        u.poisonTick -= dt;
        if (u.poisonTick <= 0) {
          u.poisonTick = 0.7;
          const pDmg = Math.max(4, Math.round(u.maxHp * (u.isPlazaBoss ? 0.008 : 0.018) * u.poisonStacks));
          u.hp -= pDmg;
          u.hitFlash = Math.max(u.hitFlash, 0.05);
        }
      }

      if (u.freezeTimer > 0) {
        u.freezeTimer -= dt;
        if (u.freezeTimer <= 0) {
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

      if (u.traits.includes('regen') && !u.isPlazaBoss && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.038 * dt);
      }

      if (u.passiveTier >= 1) {
        this._tickAwakenedPassive(lanePlayer, u, myArmy, foes, def, dt);
      }

      // Restrained Attack Speed Buffs: temporary 3s team haste burst (non-stacking) + subtle elite aura
      let auraAtk = u.teamHasteTimer > 0 ? (u.teamHasteBonus || 0.15) : 0;
      for (const ally of myArmy) {
        if (ally !== u && ally.hp > 0 && ally.traits.includes('aura_atk') && Math.hypot(ally.x - u.x, ally.y - u.y) < 135) {
          auraAtk = Math.max(auraAtk, ally.passiveTier >= 3 ? 0.24 : 0.16);
        }
      }

      const berserkBonus = u.skillId === 'berserk_roar'
        ? Math.max(0, (1 - u.hp / Math.max(1, u.maxHp)) * 0.8)
        : 0;
      const frenzyBonus = u.frenzyTimer > 0 ? (0.45 + u.passiveTier * 0.15) : 0;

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

      const effSpeed = u.speed * (u.slowTimer > 0 ? 0.52 : 1) * (u.frenzyTimer > 0 ? 1.25 : 1);
      const effRange = u.range + (nearest?.isPlazaBoss ? 22 : 0);

      if (nearest && bestDist <= effRange) {
        if (Math.abs(nearest.x - u.x) > 4) u.facing = nearest.x >= u.x ? 1 : -1;
        u.atkTimer -= dt;
        if (u.atkTimer <= 0) {
          const ownerP = u.ownerIdx >= 0 ? this.players[u.ownerIdx] : this.human;
          u.atkTimer = (u.ownerIdx >= 0 ? this._calcAttackCooldown(ownerP, def, auraAtk, berserkBonus, frenzyBonus) : def.cd)
            * (u.slowTimer > 0 ? 1.42 : 1);
          u.attackSwing = 1.0;
          const dx = nearest.x - u.x;
          const dy = nearest.y - u.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const nx = dx / dist, ny = dy / dist;
          const school = u.school || 'normal';
          const style = SCHOOL_STYLE[school] || SCHOOL_STYLE.normal;

          u.energy = Math.min(u.maxEnergy, (u.energy || 0) + (def.isMega ? 26 : def.legendary ? 22 : 18));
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
        u.walkPhase += dt * (effSpeed * 0.20);
        let vx = (dx / dist) * effSpeed;
        let vy = (dy / dist) * effSpeed;
        for (const other of myArmy) {
          if (other === u || other.hp <= 0) continue;
          const sx = u.x - other.x, sy = u.y - other.y;
          const sd = Math.hypot(sx, sy);
          if (sd > 0.1 && sd < 40) {
            vx += (sx / sd) * 56;
            vy += (sy / sd) * 56;
          }
        }
        u.x = Math.max(ZONES.battleLeft + 24, Math.min(ZONES.battleRight - 24, u.x + vx * dt));
        u.y = Math.max(ZONES.battleTop + 8, Math.min(ZONES.battleBottom - 10, u.y + vy * dt));
      } else if (side === 'enemy') {
        u.isMoving = true;
        u.walkPhase += dt * (effSpeed * 0.22);
        u.y -= effSpeed * 1.15 * dt;
        if (u.y <= ZONES.battleTop + 8) {
          u.hp = -9999;
          u.leaked = true;
          const lifeLoss = u.isPlazaBoss ? (u.leakLives || 3) : 1;
          lanePlayer.lives = Math.max(0, lanePlayer.lives - lifeLoss);
          lanePlayer.leakedThisWave = (lanePlayer.leakedThisWave || 0) + lifeLoss;
          if (lanePlayer.isHuman) {
            sfx.leak();
            if (u.isPlazaBoss && this.cb.onShake) this.cb.onShake(10);
            this._addFloat(lanePlayer, u.x, ZONES.fenceY + 8, u.isPlazaBoss ? `☠ 霸主突防 -${lifeLoss}命!` : `漏怪 -${lifeLoss}命!`, '#ff4d4d', true);
          }
          if (this.cb.onHudDirty) this.cb.onHudDirty();
        }
      }
    }
  }

  _tickAwakenedPassive(lanePlayer, u, myArmy, foes, def, dt) {
    const pid = u.passiveId;
    const tier = u.passiveTier;
    if (
      !pid || tier <= 0 ||
      pid === 'plain_troop' || pid === 'team_atk_aura' || pid === 'team_armor_aura' ||
      pid === 'light_debuff' || pid === 'blade_frenzy' || pid === 'plague_spread'
    ) return;

    u.passiveTimer -= dt;
    if (u.passiveTimer > 0) return;

    const livingFoes = foes.filter(f => f.hp > 0);
    if (livingFoes.length === 0) {
      u.passiveTimer = 0.4;
      return;
    }

    // Restrained Supporting Troop: Brief 3s Team Attack-Speed Burst every 7s (non-stacking!)
    if (pid === 'team_haste_burst') {
      u.passiveTimer = 7.0;
      u.passiveFlash = 1.0;
      const hasteAmt = tier >= 2 ? 0.20 : 0.15;
      for (const a of myArmy) {
        if (a.hp > 0) {
          a.teamHasteTimer = Math.max(a.teamHasteTimer || 0, 3.0);
          a.teamHasteBonus = Math.max(a.teamHasteBonus || 0, hasteAmt);
        }
      }
      pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 195, color: '#38bdf8', life: 0.42, maxLife: 0.42, lineWidth: 2.2 });
      if (lanePlayer.isHuman && u.side === 'ally') {
        sfx.hasteHorn();
        if (lanePlayer.floatTexts.length < 24) {
          this._addFloat(lanePlayer, u.x, u.y - 24, `💨 全员攻速+${Math.round(hasteAmt * 100)}% (3s)`, '#7dd3fc', false);
        }
      }
      return;
    }

    // Restrained Supporting Troop: Modest Single-Target Lowest-HP Ally Heal every 3.5s
    if (pid === 'single_mend') {
      u.passiveTimer = 3.5;
      u.passiveFlash = 0.85;
      const wounded = myArmy
        .filter(a => a.hp > 0 && a.hp < a.maxHp * 0.96)
        .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp));
      if (wounded.length > 0) {
        const tgt = wounded[0];
        const pct = tier >= 2 ? 0.10 : 0.07;
        const healAmt = Math.max(12, Math.round(tgt.maxHp * pct * (this.timer < 62 ? 0.5 : 1)));
        tgt.hp = Math.min(tgt.maxHp, tgt.hp + healAmt);
        pushVfx(lanePlayer, { kind: 'heal_beam', x: u.x, y: u.y - 10, x2: tgt.x, y2: tgt.y - 8, life: 0.34, maxLife: 0.34 });
        pushVfx(lanePlayer, { kind: 'heal_plus', x: tgt.x, y: tgt.y - 14, vy: -28, life: 0.42, maxLife: 0.42 });
        if (lanePlayer.isHuman && u.side === 'ally') sfx.healChime();
      }
      return;
    }

    if (pid === 'global_burn') {
      const interval = tier >= 3 ? 0.45 : (tier === 2 ? 0.58 : 0.72);
      u.passiveTimer = interval;
      u.passiveFlash = 1.0;

      const isFireSpirit = def.family === 'ash_imp';
      const baseFactor = (tier >= 3 ? 0.58 : (tier === 2 ? 0.42 : 0.34)) * (isFireSpirit ? 1.25 : 0.92);

      pushVfx(lanePlayer, {
        kind: 'global_burn_wave',
        x: u.x,
        y: u.y,
        r: tier >= 3 ? 420 : (tier === 2 ? 340 : 280),
        color: tier >= 3 ? '#ffdd57' : '#ff6b2b',
        life: 0.48,
        maxLife: 0.48,
      });
      if (lanePlayer.isHuman && u.side === 'ally') {
        sfx.burnPulse();
        if (Math.random() < 0.35 && lanePlayer.floatTexts.length < 24) {
          this._addFloat(lanePlayer, u.x, u.y - 26, tier >= 3 ? '🔥 日冕全屏焚灭!' : '🔥 焚世焦热!', '#ff9f43', tier >= 2);
        }
      }

      const dmgScale = this.combatDmgScale || 0.78;
      let fxCount = 0;
      for (const f of livingFoes) {
        const fDef = UNITS[f.typeId];
        if (!fDef) continue;
        const isLowerLvl = !f.isPlazaBoss && fDef.lvl < def.lvl * 0.65;
        const lowLvlMult = isLowerLvl ? (isFireSpirit || tier >= 3 ? 3.2 : 2.6) : 1.0;
        const elMult = getTypeMultiplier(def.atk, fDef.def);
        const tickDmg = Math.max(3, Math.round(u.dmg * baseFactor * lowLvlMult * (0.65 + 0.35 * elMult) * dmgScale));

        f.hp -= tickDmg;
        f.burnTimer = Math.max(f.burnTimer, tier >= 3 ? 3.2 : 2.2);
        f.hitFlash = Math.max(f.hitFlash, 0.08);
        f.lastAttacker = u;
        if (tier >= 3) f.armorShred = Math.min(8, (f.armorShred || 0) + 1);
        this._recordDamage(lanePlayer, u, tickDmg);

        if (fxCount < 8) {
          fxCount++;
          pushVfx(lanePlayer, {
            kind: 'flame_puff',
            x: f.x + (Math.random() - 0.5) * 12,
            y: f.y - 4,
            vx: (Math.random() - 0.5) * 18,
            vy: -54 - Math.random() * 40,
            r: isLowerLvl ? 8.5 : 5.5,
            life: 0.36,
            maxLife: 0.36,
          });
        }
        if (lanePlayer.isHuman && u.side === 'ally' && lanePlayer.floatTexts.length < 28 && (isLowerLvl || Math.random() < 0.28)) {
          this._addFloat(lanePlayer, f.x, f.y - 16, isLowerLvl ? `🔥焚灭 -${tickDmg}` : `🔥-${tickDmg}`, isLowerLvl ? '#ffdd57' : '#ff8c42', isLowerLvl && tickDmg >= 120);
        }
      }
      return;
    }

    if (pid === 'chain_storm') {
      u.passiveTimer = tier >= 3 ? 0.95 : (tier === 2 ? 1.25 : 1.6);
      u.passiveFlash = 1.0;
      const strikes = tier >= 3 ? 5 : (tier === 2 ? 3 : 2);
      const targets = livingFoes.sort((a, b) => a.hp - b.hp).slice(0, strikes);
      for (const f of targets) {
        const fDef = UNITS[f.typeId];
        const lowMult = (!f.isPlazaBoss && fDef && fDef.lvl < def.lvl * 0.65) ? 2.2 : 1.0;
        const zapDmg = Math.max(6, Math.round(u.dmg * (0.55 + tier * 0.16) * lowMult * (this.combatDmgScale || 0.78)));
        f.hp -= zapDmg;
        f.shockTimer = Math.max(f.shockTimer, 1.2);
        if (tier >= 2 && !f.isPlazaBoss) f.stunTimer = Math.max(f.stunTimer, 0.35);
        f.hitFlash = 0.1;
        f.lastAttacker = u;
        this._recordDamage(lanePlayer, u, zapDmg);
        pushVfx(lanePlayer, { kind: 'lightning', x: f.x + (Math.random() - 0.5) * 16, y: f.y - 140, x2: f.x, y2: f.y - 4, color: tier >= 3 ? '#7dd3fc' : '#ffe14d', thick: tier >= 3, life: 0.24, maxLife: 0.24 });
        if (lanePlayer.isHuman && u.side === 'ally' && lanePlayer.floatTexts.length < 28) {
          this._addFloat(lanePlayer, f.x, f.y - 16, `⚡-${zapDmg}`, '#ffe14d', lowMult > 1);
        }
      }
      if (lanePlayer.isHuman && u.side === 'ally') sfx.elementHit('lightning', false);
      return;
    }

    if (pid === 'frost_aura') {
      u.passiveTimer = tier >= 3 ? 0.72 : (tier === 2 ? 0.92 : 1.15);
      u.passiveFlash = 1.0;
      const rad = tier >= 3 ? 250 : (tier === 2 ? 195 : 155);
      pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: rad, color: '#6ce5ff', life: 0.4, maxLife: 0.4, lineWidth: tier >= 3 ? 3.5 : 2.2 });
      const hits = livingFoes.filter(f => Math.hypot(f.x - u.x, f.y - u.y) <= rad);
      for (const f of hits) {
        const fDef = UNITS[f.typeId];
        const lowMult = (!f.isPlazaBoss && fDef && fDef.lvl < def.lvl * 0.65) ? 2.2 : 1.0;
        const frostDmg = Math.max(4, Math.round(u.dmg * (0.34 + tier * 0.12) * lowMult * (this.combatDmgScale || 0.78)));
        f.hp -= frostDmg;
        f.slowTimer = Math.max(f.slowTimer, 2.0);
        f.lastAttacker = u;
        this._recordDamage(lanePlayer, u, frostDmg);
        if (tier >= 2 && !f.isPlazaBoss && Math.random() < (tier >= 3 ? 0.38 : 0.22)) {
          this._applySolidFreeze(lanePlayer, f, tier >= 3 ? 1.35 : 0.95);
        }
      }
      return;
    }

    if (pid === 'gravity_crush') {
      u.passiveTimer = tier >= 3 ? 1.35 : (tier === 2 ? 1.75 : 2.2);
      u.passiveFlash = 1.0;
      const focus = livingFoes[0];
      const rad = tier >= 3 ? 155 : (tier === 2 ? 125 : 98);
      pushVfx(lanePlayer, { kind: 'vortex', x: focus.x, y: focus.y + 4, r: rad * 0.72, life: 0.65, maxLife: 0.65 });
      const hits = livingFoes.filter(f => Math.hypot(f.x - focus.x, f.y - focus.y) <= rad);
      const execPct = tier >= 3 ? 0.26 : (tier === 2 ? 0.20 : 0.14);
      for (const f of hits) {
        if (!f.isPlazaBoss) {
          f.x += (focus.x - f.x) * 0.32;
          f.y += (focus.y - f.y) * 0.32;
        }
        f.armorShred = Math.min(8, (f.armorShred || 0) + tier);
        const fDef = UNITS[f.typeId];
        const lowMult = (!f.isPlazaBoss && fDef && fDef.lvl < def.lvl * 0.65) ? 2.2 : 1.0;
        let vDmg = Math.max(6, Math.round(u.dmg * (0.48 + tier * 0.16) * lowMult * (this.combatDmgScale || 0.78)));
        if (!f.isPlazaBoss && f.hp / Math.max(1, f.maxHp) <= execPct) {
          vDmg = Math.max(vDmg, Math.round(f.hp + 10));
          if (lanePlayer.isHuman && u.side === 'ally' && lanePlayer.floatTexts.length < 28) {
            this._addFloat(lanePlayer, f.x, f.y - 18, '👁 虚空湮灭!', '#e879f9', true);
          }
        }
        f.hp -= vDmg;
        f.hitFlash = 0.1;
        f.lastAttacker = u;
        this._recordDamage(lanePlayer, u, vDmg);
      }
      return;
    }

    if (pid === 'quake_aftershock') {
      u.passiveTimer = tier >= 3 ? 1.5 : (tier === 2 ? 1.9 : 2.4);
      u.passiveFlash = 1.0;
      const rad = tier >= 3 ? 185 : (tier === 2 ? 145 : 115);
      const shieldGain = Math.round(u.maxHp * (0.09 + tier * 0.04));
      u.shieldHp = Math.min(Math.round(u.maxHp * 0.45), (u.shieldHp || 0) + shieldGain);
      pushVfx(lanePlayer, { kind: 'ground_crack', x: u.x, y: u.y + 8, r: rad * 0.65, seed: Math.random() * 10, life: 1.1, maxLife: 1.1 });
      pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: rad, color: '#f59e0b', life: 0.38, maxLife: 0.38, lineWidth: 3.4 });
      for (const f of livingFoes) {
        if (Math.hypot(f.x - u.x, f.y - u.y) <= rad) {
          const fDef = UNITS[f.typeId];
          const lowMult = (!f.isPlazaBoss && fDef && fDef.lvl < def.lvl * 0.65) ? 2.2 : 1.0;
          const qDmg = Math.max(6, Math.round(u.dmg * (0.55 + tier * 0.18) * lowMult * (this.combatDmgScale || 0.78)));
          f.hp -= qDmg;
          if (!f.isPlazaBoss) f.stunTimer = Math.max(f.stunTimer, tier >= 3 ? 0.8 : 0.5);
          f.hitFlash = 0.1;
          f.lastAttacker = u;
          this._recordDamage(lanePlayer, u, qDmg);
        }
      }
      return;
    }

    if (pid === 'sanctuary_pulse') {
      u.passiveTimer = tier >= 3 ? 1.4 : (tier === 2 ? 1.75 : 2.2);
      u.passiveFlash = 1.0;
      const rad = tier >= 3 ? 210 : (tier === 2 ? 165 : 130);
      if (lanePlayer.isHuman && u.side === 'ally') sfx.healChime();
      pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: rad, color: '#4ade80', life: 0.42, maxLife: 0.42, lineWidth: 2.8 });
      for (const a of myArmy) {
        if (a.hp > 0 && a.hp < a.maxHp && Math.hypot(a.x - u.x, a.y - u.y) <= rad) {
          const hAmt = Math.round(a.maxHp * (0.06 + tier * 0.03) * (this.timer < 62 ? 0.5 : 1));
          a.hp = Math.min(a.maxHp, a.hp + hAmt);
          pushVfx(lanePlayer, { kind: 'heal_plus', x: a.x, y: a.y - 12, vy: -30, life: 0.42, maxLife: 0.42 });
        }
      }
      const pushDir = u.side === 'ally' ? 1 : -1;
      for (const f of livingFoes) {
        if (Math.hypot(f.x - u.x, f.y - u.y) <= rad * 0.85) {
          const sDmg = Math.max(4, Math.round(u.dmg * (0.35 + tier * 0.12) * (this.combatDmgScale || 0.78)));
          f.hp -= sDmg;
          if (!f.isPlazaBoss) {
            f.y = Math.max(ZONES.battleTop + 14, Math.min(ZONES.battleBottom - 12, f.y + pushDir * (12 + tier * 5)));
          }
          f.lastAttacker = u;
          this._recordDamage(lanePlayer, u, sDmg);
        }
      }
    }
  }

  _performBasicSkillAttack(lanePlayer, u, nearest, myArmy, foes, nx, ny, dist, school, style, def) {
    const sk = u.skillId;
    u.castAnim = 0.24;

    if (sk === 'tesla_spray') {
      u.lungeX = nx * 6;
      u.lungeY = ny * 6;
      const sprayRadius = 152 + u.passiveTier * 22;
      const maxTargets = 3 + u.passiveTier * 2;
      const nearby = foes
        .filter(f => f.hp > 0 && Math.hypot(f.x - u.x, f.y - u.y) <= sprayRadius)
        .sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))
        .slice(0, maxTargets);
      const targets = nearby.length > 0 ? nearby : [nearest];
      spawnTeslaSpray(lanePlayer, u.x, u.y, targets, sprayRadius, u.passiveTier >= 3);
      if (lanePlayer.isHuman) sfx.elementHit('lightning', false);
      for (const t of targets) {
        this._applyHit(lanePlayer, u, t, false, false, t === nearest ? 0.95 : 0.72, true);
      }
      return;
    }

    if (sk === 'sky_thunder') {
      const hitSet = [nearest];
      let prev = nearest;
      pushVfx(lanePlayer, { kind: 'lightning', x: u.x, y: u.y - 12, x2: nearest.x, y2: nearest.y - 8, color: '#ffe14d', thick: true, life: 0.24, maxLife: 0.24 });
      this._applyHit(lanePlayer, u, nearest, false, false, 1.0, true);
      const hops = 2 + u.passiveTier;
      for (let hop = 0; hop < hops; hop++) {
        const nextF = foes.find(f => f.hp > 0 && !hitSet.includes(f) && Math.hypot(f.x - prev.x, f.y - prev.y) < 130);
        if (!nextF) break;
        hitSet.push(nextF);
        pushVfx(lanePlayer, { kind: 'lightning', x: prev.x, y: prev.y - 8, x2: nextF.x, y2: nextF.y - 8, color: '#7dd3fc', life: 0.22, maxLife: 0.22 });
        this._applyHit(lanePlayer, u, nextF, false, false, 0.72, true);
        prev = nextF;
      }
      if (lanePlayer.isHuman) sfx.elementHit('lightning', false);
      return;
    }

    if (sk === 'ally_heal' || sk === 'forest_sanctuary') {
      const wounded = myArmy
        .filter(a => a.hp > 0 && a.hp < a.maxHp * 0.96)
        .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp));
      if (wounded.length > 0) {
        const targetAlly = wounded[0];
        const healAmt = Math.round((u.dmg * 1.15 + targetAlly.maxHp * 0.045) * (this.timer < 62 ? 0.5 : 1));
        targetAlly.hp = Math.min(targetAlly.maxHp, targetAlly.hp + healAmt);
        pushVfx(lanePlayer, { kind: 'heal_beam', x: u.x, y: u.y - 10, x2: targetAlly.x, y2: targetAlly.y - 8, life: 0.36, maxLife: 0.36 });
        pushVfx(lanePlayer, { kind: 'heal_plus', x: targetAlly.x + (Math.random() - 0.5) * 14, y: targetAlly.y - 12, vy: -32, life: 0.48, maxLife: 0.48 });
      }
      const spd = 330;
      lanePlayer.projectiles.push({
        x: u.x + nx * 12, y: u.y - 8 + ny * 10, vx: nx * spd, vy: ny * spd,
        life: dist / spd + 0.18, color: style.main, school, radius: 5.0,
        attacker: u, target: nearest, aoe: false, isUlt: false,
      });
      return;
    }

    if (sk === 'hydro_beam') {
      const endX = u.x + nx * Math.max(dist + 60, 175);
      const endY = u.y - 8 + ny * Math.max(dist + 60, 175);
      pushVfx(lanePlayer, { kind: 'beam', x: u.x, y: u.y - 10, x2: endX, y2: endY, color: '#38bdf8', thick: u.passiveTier >= 3, life: 0.24, maxLife: 0.24 });
      if (lanePlayer.isHuman) sfx.elementHit('water', false);
      for (const f of foes) {
        if (f.hp <= 0) continue;
        const vx = endX - u.x, vy = endY - (u.y - 8);
        const len2 = Math.max(1, vx * vx + vy * vy);
        const proj = Math.max(0, Math.min(1, ((f.x - u.x) * vx + (f.y - (u.y - 8)) * vy) / len2));
        const px = u.x + proj * vx, py = (u.y - 8) + proj * vy;
        if (Math.hypot(f.x - px, f.y - py) <= 28) {
          this._applyHit(lanePlayer, u, f, false, false, f === nearest ? 1.0 : 0.74, false);
        }
      }
      return;
    }

    if (sk === 'flame_breath' || sk === 'dragon_inferno') {
      u.lungeX = nx * 9;
      u.lungeY = ny * 9;
      pushVfx(lanePlayer, {
        kind: 'flame_cone', x: u.x, y: u.y - 8, x2: nearest.x, y2: nearest.y - 6,
        color: style.main, wide: sk === 'dragon_inferno' || u.passiveTier >= 3, life: 0.3, maxLife: 0.3,
      });
      if (lanePlayer.isHuman) sfx.elementHit(school, false);
      this._applyHit(lanePlayer, u, nearest, true, false, 1.0);
      return;
    }

    if (sk === 'tidal_push') {
      u.lungeX = nx * 16;
      u.lungeY = ny * 14;
      pushVfx(lanePlayer, { kind: 'tidal_wave', x: u.x, y: u.y - 4, angle: Math.atan2(ny, nx), life: 0.32, maxLife: 0.32 });
      this._applyHit(lanePlayer, u, nearest, true, false, 1.0);
      const pushDir = u.side === 'ally' ? 1 : -1;
      for (const f of foes) {
        if (f.hp > 0 && !f.isPlazaBoss && Math.hypot(f.x - nearest.x, f.y - nearest.y) <= 60) {
          f.y = Math.max(ZONES.battleTop + 14, Math.min(ZONES.battleBottom - 12, f.y + pushDir * 24));
          f.knockY = pushDir * 14;
        }
      }
      return;
    }

    if (sk === 'lava_pool') {
      u.lungeX = nx * 14;
      u.lungeY = ny * 12;
      pushVfx(lanePlayer, { kind: 'slash', x: (u.x + nearest.x) * 0.5, y: (u.y + nearest.y) * 0.5 - 6, angle: Math.atan2(ny, nx), r: 28, color: '#ff6b2b', life: 0.22, maxLife: 0.22 });
      this._applyHit(lanePlayer, u, nearest, true, false, 1.0);
      if (lanePlayer.hazards.length < 14) {
        lanePlayer.hazards.push({ kind: 'lava', side: u.side, source: u, x: nearest.x, y: nearest.y + 6, r: 46 + u.passiveTier * 6, dps: Math.max(6, Math.round(u.dmg * 0.34)), life: 2.6, tick: 0.4 });
        pushVfx(lanePlayer, { kind: 'lava_pool', x: nearest.x, y: nearest.y + 6, r: 46 + u.passiveTier * 6, life: 2.6, maxLife: 2.6 });
      }
      return;
    }

    if (sk === 'phoenix_freeze') {
      const targets = foes
        .filter(f => f.hp > 0 && Math.hypot(f.x - u.x, f.y - u.y) <= u.range + 50)
        .slice(0, u.passiveTier >= 3 ? 5 : 3);
      for (const t of targets) {
        const tdx = t.x - u.x, tdy = t.y - u.y;
        const td = Math.max(1, Math.hypot(tdx, tdy));
        const spd = 460;
        lanePlayer.projectiles.push({
          x: u.x + (tdx / td) * 14, y: u.y - 10,
          vx: (tdx / td) * spd, vy: (tdy / td) * spd,
          life: td / spd + 0.14, color: '#6ce5ff', school: 'ice', radius: 6.4,
          attacker: u, target: t, aoe: false, isUlt: false, powerMult: t === nearest ? 1.0 : 0.74,
        });
      }
      return;
    }

    if (u.range >= 65) {
      u.lungeX = -nx * 5;
      u.lungeY = -ny * 5;
      const pan = Math.max(-0.65, Math.min(0.65, (u.x - 300) / 240));
      if (school === 'lightning') {
        pushVfx(lanePlayer, { kind: 'lightning', x: u.x, y: u.y - 12, x2: nearest.x, y2: nearest.y - 8, color: '#ffe14d', life: 0.22, maxLife: 0.22 });
        this._applyHit(lanePlayer, u, nearest, u.traits.includes('aoe'), false);
      } else {
        const spd = school === 'ice' ? 370 : 335;
        if (lanePlayer.isHuman) sfx.rangedCast(school, pan);
        lanePlayer.projectiles.push({
          x: u.x + nx * 14, y: u.y - 8 + ny * 10,
          vx: nx * spd, vy: ny * spd,
          life: dist / spd + 0.18, color: style.main, school,
          radius: def.isMega ? 7.8 : (def.legendary ? 6.8 : 5.0),
          attacker: u, target: nearest, aoe: u.traits.includes('aoe'), isUlt: false,
        });
      }
    } else {
      u.lungeX = nx * 18;
      u.lungeY = ny * 15;
      const pan = Math.max(-0.65, Math.min(0.65, (nearest.x - 300) / 240));
      if (lanePlayer.isHuman) sfx.meleeSlash(def.isMega || def.legendary || def.row === 'front', pan);
      if (school === 'psychic' || school === 'poison') {
        pushVfx(lanePlayer, { kind: 'shadow_claw', x: nearest.x, y: nearest.y - 8, angle: Math.atan2(ny, nx), color: style.main, life: 0.24, maxLife: 0.24 });
      } else {
        pushVfx(lanePlayer, {
          kind: 'slash', x: (u.x + nearest.x) * 0.5, y: (u.y + nearest.y) * 0.5 - 8,
          angle: Math.atan2(ny, nx), r: def.isMega ? 38 : (def.legendary ? 34 : 25),
          color: style.main, life: 0.22, maxLife: 0.22,
        });
      }
      this._applyHit(lanePlayer, u, nearest, u.traits.includes('aoe'), false);
    }
  }

  _castSignatureUltimate(lanePlayer, u, target, myArmy, foes, school, style, def) {
    const sk = u.skillId;
    u.castAnim = 0.4;
    const dx = target.x - u.x, dy = target.y - u.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    u.lungeX = (dx / dist) * 14;
    u.lungeY = (dy / dist) * 14;

    pushVfx(lanePlayer, { kind: 'cast_sigil', x: u.x, y: u.y + 8, r: def.isMega ? 54 : (def.legendary ? 46 : 32), color: def.isMega ? '#ffe066' : style.main, life: 0.48, maxLife: 0.48 });

    if (lanePlayer.isHuman) {
      const ultPan = Math.max(-0.65, Math.min(0.65, (u.x - 300) / 240));
      sfx.elementHit(school, true, ultPan);
      if ((u.side === 'ally' || def.legendary || def.isMega || u.isPlazaBoss) && lanePlayer.floatTexts.length < 24) {
        this._addFloat(lanePlayer, u.x, u.y - 28, `${def.isMega ? '🌟' : '✦'} ${def.skillName}`, def.isMega ? '#ffe066' : style.hi, true);
      }
      if ((def.legendary || def.isMega || u.isPlazaBoss) && this.cb.onShake) this.cb.onShake(def.isMega ? 8 : 6);
    }

    if (sk === 'tesla_spray') {
      const victims = foes
        .filter(f => f.hp > 0 && Math.hypot(f.x - u.x, f.y - u.y) <= (def.isMega ? 240 : 190))
        .slice(0, def.isMega ? 9 : 6);
      const list = victims.length > 0 ? victims : [target];
      spawnTeslaSpray(lanePlayer, u.x, u.y, list, def.isMega ? 230 : 185, true);
      for (const v of list) {
        if (!v.isPlazaBoss) v.stunTimer = Math.max(v.stunTimer, 0.8);
        this._applyHit(lanePlayer, u, v, false, true, def.isMega ? 1.85 : 1.55, true);
      }
      return;
    }

    if (sk === 'phoenix_freeze' || sk === 'frost_spikes' || sk === 'counter_freeze') {
      if (sk === 'counter_freeze') u.shieldHp = (u.shieldHp || 0) + Math.round(u.maxHp * 0.25);
      const cx = sk === 'counter_freeze' ? u.x : target.x;
      const cy = sk === 'counter_freeze' ? u.y : target.y;
      const rad = (sk === 'phoenix_freeze' ? 132 : 100) + (def.isMega ? 40 : 0);
      pushVfx(lanePlayer, { kind: 'blizzard', x: cx, y: cy, r: rad, life: 0.72, maxLife: 0.72 });
      spawnFreezeSnap(lanePlayer, cx, cy, def.isMega ? 1.85 : (sk === 'phoenix_freeze' ? 1.65 : 1.3));
      if (lanePlayer.isHuman) sfx.freezeSnap();
      const hits = foes.filter(f => f.hp > 0 && Math.hypot(f.x - cx, f.y - cy) <= rad).slice(0, def.isMega ? 9 : 6);
      for (const f of hits) {
        if (!f.isPlazaBoss) this._applySolidFreeze(lanePlayer, f, def.isMega ? 2.0 : (sk === 'phoenix_freeze' ? 1.75 : 1.25));
        this._applyHit(lanePlayer, u, f, false, true, f === target ? 1.75 : 1.12, true);
      }
      return;
    }

    if (sk === 'sky_thunder' || sk === 'aura_haste') {
      const strikes = foes.filter(f => f.hp > 0).slice(0, def.isMega ? 6 : (sk === 'sky_thunder' ? 4 : 2));
      for (const f of strikes) {
        pushVfx(lanePlayer, { kind: 'lightning', x: f.x + (Math.random() - 0.5) * 14, y: f.y - 175, x2: f.x, y2: f.y, color: '#ffe14d', thick: true, life: 0.34, maxLife: 0.34 });
        pushVfx(lanePlayer, { kind: 'pillar', x: f.x, y: f.y, color: '#ffe14d', width: 34, life: 0.32, maxLife: 0.32 });
        spawnElementalImpact(lanePlayer, f.x, f.y, 'lightning', 1.45);
        if (!f.isPlazaBoss) f.stunTimer = Math.max(f.stunTimer, 0.85);
        this._applyHit(lanePlayer, u, f, false, true, 1.65, true);
      }
      return;
    }

    if (sk === 'fire_meteor' || sk === 'burn_shred') {
      const drops = def.isMega ? 2 : 1;
      const targets = foes.filter(f => f.hp > 0).slice(0, drops);
      const dropList = targets.length > 0 ? targets : [target];
      for (const dtgt of dropList) {
        pushVfx(lanePlayer, { kind: 'sky_meteor', x: dtgt.x, y: dtgt.y, life: 0.42, maxLife: 0.42 });
        spawnElementalImpact(lanePlayer, dtgt.x, dtgt.y, 'fire', def.isMega ? 2.0 : 1.75);
        const hits = foes.filter(f => f.hp > 0 && Math.hypot(f.x - dtgt.x, f.y - dtgt.y) <= (def.isMega ? 130 : 102)).slice(0, 7);
        for (const f of hits) this._applyHit(lanePlayer, u, f, false, true, f === dtgt ? 1.9 : 1.15, true);
      }
      if (lanePlayer.isHuman && this.cb.onShake) this.cb.onShake(6);
      return;
    }

    if (sk === 'blink_strike' || sk === 'execute_slash') {
      const aliveFoes = foes.filter(f => f.hp > 0);
      let victim = target;
      if (aliveFoes.length > 0) {
        victim = sk === 'execute_slash'
          ? aliveFoes.sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0]
          : aliveFoes.sort((a, b) => Math.hypot(b.x - u.x, b.y - u.y) - Math.hypot(a.x - u.x, a.y - u.y))[0];
      }
      const ox = u.x, oy = u.y;
      u.x = victim.x + (Math.random() < 0.5 ? -28 : 28);
      u.y = victim.y;
      pushVfx(lanePlayer, { kind: 'blink_trail', x: ox, y: oy - 10, x2: u.x, y2: u.y - 10, color: style.main, life: 0.34, maxLife: 0.34 });
      pushVfx(lanePlayer, { kind: 'shadow_claw', x: victim.x, y: victim.y - 8, angle: -0.7, color: style.main, life: 0.32, maxLife: 0.32 });
      const execMult = (sk === 'execute_slash' && victim.hp < victim.maxHp * 0.45) ? 2.8 : 2.25;
      this._applyHit(lanePlayer, u, victim, def.isMega, true, execMult, false);
      return;
    }

    if (sk === 'ally_heal' || sk === 'forest_sanctuary') {
      const wounded = myArmy
        .filter(a => a.hp > 0)
        .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))
        .slice(0, def.isMega ? 6 : (sk === 'forest_sanctuary' ? 5 : 3));
      if (lanePlayer.isHuman && wounded.length > 0) sfx.healChime();
      for (const a of wounded) {
        const healAmt = Math.round((u.dmg * 1.65 + a.maxHp * 0.09) * (this.timer < 62 ? 0.5 : 1));
        a.hp = Math.min(a.maxHp, a.hp + healAmt);
        pushVfx(lanePlayer, { kind: 'heal_beam', x: u.x, y: u.y - 10, x2: a.x, y2: a.y - 8, life: 0.45, maxLife: 0.45 });
        pushVfx(lanePlayer, { kind: 'ring', x: a.x, y: a.y, r: 36, color: '#4ade80', life: 0.4, maxLife: 0.4, lineWidth: 2.6 });
        pushVfx(lanePlayer, { kind: 'heal_plus', x: a.x, y: a.y - 14, vy: -36, life: 0.55, maxLife: 0.55 });
      }
      if (sk === 'forest_sanctuary' || def.isMega) {
        spawnElementalImpact(lanePlayer, target.x, target.y, 'grass', 1.65);
        this._applyHit(lanePlayer, u, target, true, true, 1.45);
      }
      return;
    }

    if (sk === 'void_vortex' || sk === 'astral_rift') {
      pushVfx(lanePlayer, { kind: 'vortex', x: target.x, y: target.y + 6, r: def.isMega ? 105 : 80, life: 0.9, maxLife: 0.9 });
      if (sk === 'astral_rift' || def.isMega) {
        pushVfx(lanePlayer, { kind: 'beam', x: u.x, y: u.y - 10, x2: target.x, y2: target.y - 6, color: '#d946ef', thick: true, life: 0.36, maxLife: 0.36 });
      }
      spawnElementalImpact(lanePlayer, target.x, target.y, 'psychic', 1.75);
      const pulled = foes.filter(f => f.hp > 0 && Math.hypot(f.x - target.x, f.y - target.y) <= (def.isMega ? 150 : 120)).slice(0, 8);
      for (const f of pulled) {
        if (!f.isPlazaBoss) {
          f.x += (target.x - f.x) * 0.42;
          f.y += (target.y - f.y) * 0.42;
        }
        f.armorShred = Math.min(8, (f.armorShred || 0) + 2);
        this._applyHit(lanePlayer, u, f, false, true, f === target ? 1.85 : 1.08, true);
      }
      return;
    }

    if (sk === 'iron_wall') {
      const gain = Math.round(u.maxHp * (def.isMega ? 0.32 : 0.24));
      u.shieldHp = Math.min(Math.round(u.maxHp * 0.48), (u.shieldHp || 0) + gain);
      pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 56, color: '#facc15', life: 0.45, maxLife: 0.45, lineWidth: 4 });
      if (lanePlayer.isHuman) this._addFloat(lanePlayer, u.x, u.y - 22, `🛡️ 护盾 +${gain}`, '#fde047', true);
      spawnElementalImpact(lanePlayer, target.x, target.y, 'fighter', 1.4);
      this._applyHit(lanePlayer, u, target, true, true, 1.4);
      return;
    }

    if (sk === 'venom_cloud') {
      spawnElementalImpact(lanePlayer, target.x, target.y, 'poison', 1.8);
      if (lanePlayer.hazards.length < 14) {
        lanePlayer.hazards.push({ kind: 'venom', side: u.side, source: u, x: target.x, y: target.y, r: def.isMega ? 84 : 66, dps: Math.max(8, Math.round(u.dmg * 0.45)), life: 3.4, tick: 0.4 });
      }
      const hits = foes.filter(f => f.hp > 0 && Math.hypot(f.x - target.x, f.y - target.y) <= (def.isMega ? 110 : 86)).slice(0, 7);
      for (const f of hits) {
        f.armorShred = Math.min(8, (f.armorShred || 0) + 2);
        f.poisonStacks = Math.min(5, (f.poisonStacks || 0) + 2);
        this._applyHit(lanePlayer, u, f, false, true, f === target ? 1.6 : 1.0, true);
      }
      return;
    }

    if (sk === 'sonic_barrage') {
      const bolts = def.isMega ? 7 : 5;
      const targets = foes.filter(f => f.hp > 0).slice(0, bolts);
      for (let k = 0; k < bolts; k++) {
        const t = targets[k % Math.max(1, targets.length)] || target;
        const tdx = t.x - u.x, tdy = t.y - u.y;
        const td = Math.max(1, Math.hypot(tdx, tdy));
        const spd = 490;
        lanePlayer.projectiles.push({
          x: u.x, y: u.y - 8, vx: (tdx / td) * spd, vy: (tdy / td) * spd,
          life: td / spd + 0.14, color: '#f8fafc', school: 'normal', radius: 5.5,
          attacker: u, target: t, aoe: false, isUlt: true, powerMult: 0.9,
        });
      }
      return;
    }

    if (school === 'fire' || school === 'dragon') {
      pushVfx(lanePlayer, { kind: 'flame_cone', x: u.x, y: u.y - 10, x2: target.x, y2: target.y - 4, color: style.main, wide: true, life: 0.42, maxLife: 0.42 });
      spawnElementalImpact(lanePlayer, target.x, target.y, school, 1.7);
    } else if (school === 'water') {
      pushVfx(lanePlayer, { kind: 'beam', x: u.x, y: u.y - 10, x2: target.x, y2: target.y - 6, color: '#38bdf8', thick: true, life: 0.36, maxLife: 0.36 });
      spawnElementalImpact(lanePlayer, target.x, target.y, 'water', 1.65);
    } else if (school === 'fighter') {
      spawnElementalImpact(lanePlayer, target.x, target.y, 'fighter', 1.85);
      if (lanePlayer.isHuman && this.cb.onShake) this.cb.onShake(5);
    } else {
      spawnElementalImpact(lanePlayer, target.x, target.y, school, 1.55);
    }

    this._applyHit(lanePlayer, u, target, true, true, def.isMega ? 2.0 : 1.75);
    const radius = (sk === 'titan_cataclysm' || school === 'dragon' || def.isMega) ? 116 : 86;
    let extra = 0;
    for (const f of foes) {
      if (f === target || f.hp <= 0) continue;
      if (Math.hypot(f.x - target.x, f.y - target.y) <= radius && extra < (def.isMega ? 7 : 5)) {
        extra++;
        if (!f.isPlazaBoss && (sk === 'quake_slam' || sk === 'titan_cataclysm' || sk === 'breaker_combo')) {
          f.stunTimer = Math.max(f.stunTimer, sk === 'titan_cataclysm' ? 1.5 : 1.0);
        }
        this._applyHit(lanePlayer, u, f, false, true, 1.0, true);
      }
    }
  }

  _applySolidFreeze(lanePlayer, victim, duration) {
    if (!victim || victim.hp <= 0 || victim.isPlazaBoss) return false;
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

    if (target.traits.includes('evade') && !isUlt && !target.isPlazaBoss && Math.random() < 0.30) {
      if (lanePlayer.isHuman && lanePlayer.floatTexts.length < 28) {
        this._addFloat(lanePlayer, target.x, target.y - 12, '闪避', '#c77dff', false);
      }
      return;
    }

    const mult = getTypeMultiplier(aDef.atk, tDef.def);
    const attackerArmy = attacker.side === 'ally' ? lanePlayer.clones : lanePlayer.enemies;
    const targetArmy = target.side === 'ally' ? lanePlayer.clones : lanePlayer.enemies;

    // Subtle capped Team ATK Aura (+6% / +9%, strictly capped at +12% team-wide!)
    let teamAtkBonus = 0;
    for (const a of attackerArmy) {
      if (a.hp > 0 && a.passiveId === 'team_atk_aura' && a.passiveTier >= 1) {
        teamAtkBonus += a.passiveTier >= 2 ? 0.09 : 0.06;
      }
    }
    teamAtkBonus = Math.min(0.12, teamAtkBonus);

    // Subtle capped Team Armor Aura (+2 / +3, strictly capped at +4 team-wide!)
    let teamArmorBonus = 0;
    for (const a of targetArmy) {
      if (a.hp > 0 && a.passiveId === 'team_armor_aura' && a.passiveTier >= 1) {
        teamArmorBonus += a.passiveTier >= 2 ? 3 : 2;
      }
    }
    teamArmorBonus = Math.min(4, teamArmorBonus);

    let armor = target.armor + teamArmorBonus - (target.armorShred || 0);
    const foeArmy = target.side === 'ally' ? lanePlayer.enemies : lanePlayer.clones;
    if (foeArmy.some(f => f.hp > 0 && f.traits.includes('aura_def') && Math.hypot(f.x - target.x, f.y - target.y) < 135)) {
      armor -= 3;
    }
    if (attacker.skillId === 'armor_pierce' && armor > 0) armor *= 0.4;
    armor = Math.max(-8, armor);

    const armorMult = armor >= 0
      ? 1 - (0.06 * armor) / (1 + 0.06 * armor)
      : 2 - Math.pow(0.94, -armor);

    const overtimeMult = (this.phase === 'battle' && this.timer < 62) ? (1 + (62 - this.timer) * 0.036) : 1.0;
    const isCrit = attacker.traits.includes('crit') && Math.random() < (attacker.frenzyTimer > 0 ? 0.45 : 0.25);
    let dmg = Math.max(1, Math.round(attacker.dmg * (this.combatDmgScale || 0.78) * (1 + teamAtkBonus) * powerMult * overtimeMult * mult * armorMult * (isCrit ? 2.0 : 1.0)));

    // Light single-target debuffer troop (slow + gentle armor sunder up to -2)
    if (attacker.passiveId === 'light_debuff' && attacker.passiveTier >= 1) {
      target.slowTimer = Math.max(target.slowTimer || 0, 1.5);
      const maxSunder = attacker.passiveTier >= 2 ? 2 : 1;
      target.armorShred = Math.min(8, Math.max(target.armorShred || 0, maxSunder));
    }

    const hitPan = Math.max(-0.65, Math.min(0.65, (target.x - 300) / 240));
    if ((target.shieldHp || 0) > 0) {
      const absorbed = Math.min(target.shieldHp, dmg);
      target.shieldHp -= absorbed;
      dmg -= absorbed;
      if (lanePlayer.isHuman && absorbed > 0) {
        sfx.shieldBlock(hitPan);
        if (lanePlayer.floatTexts.length < 26 && Math.random() < 0.35) {
          this._addFloat(lanePlayer, target.x, target.y - 16, `🛡️ 格挡`, '#fde047', false);
        }
      }
    }

    target.hp -= dmg;
    target.hitFlash = 0.13;
    target.lastAttacker = attacker;
    target.energy = Math.min(target.maxEnergy, (target.energy || 0) + 6);
    this._recordDamage(lanePlayer, attacker, dmg);

    if (!target.isPlazaBoss) {
      const kdx = target.x - attacker.x;
      const kdy = target.y - attacker.y;
      const kd = Math.max(1, Math.hypot(kdx, kdy));
      target.knockX = (kdx / kd) * (isUlt || isCrit || mult >= 2 ? 11 : 4.5);
      target.knockY = (kdy / kd) * (isUlt || isCrit || mult >= 2 ? 8.5 : 3.5);
    }

    if ((target.skillId === 'phoenix_freeze' || target.skillId === 'counter_freeze') && attacker.hp > 0) {
      const freezeDur = target.skillId === 'phoenix_freeze' ? 1.65 : 1.3;
      const froze = this._applySolidFreeze(lanePlayer, attacker, freezeDur);
      if (froze) {
        pushVfx(lanePlayer, { kind: 'ring', x: target.x, y: target.y, r: 52, color: '#a5f3fc', life: 0.32, maxLife: 0.32, lineWidth: 3 });
        pushVfx(lanePlayer, { kind: 'beam', x: target.x, y: target.y - 8, x2: attacker.x, y2: attacker.y - 6, color: '#bae6fd', life: 0.22, maxLife: 0.22 });
      }
    }

    if (target.traits.includes('thorns') && attacker.hp > 0 && Math.hypot(target.x - attacker.x, target.y - attacker.y) < 95) {
      const refDmg = Math.max(3, Math.round(dmg * 0.25));
      attacker.hp -= refDmg;
      attacker.hitFlash = 0.08;
      attacker.lastAttacker = target;
      if (target.skillId === 'lava_pool') attacker.burnTimer = Math.max(attacker.burnTimer, 1.5);
    }

    if (school === 'ice') {
      target.slowTimer = Math.max(target.slowTimer, isUlt ? 3.2 : 2.1);
      if ((attacker.skillId === 'frost_spikes' || attacker.skillId === 'phoenix_freeze') && Math.random() < 0.34) {
        this._applySolidFreeze(lanePlayer, target, 1.15);
      }
    } else if (school === 'fire' || school === 'dragon') {
      target.burnTimer = Math.max(target.burnTimer, isUlt ? 3.2 : 2.2);
      if (attacker.skillId === 'burn_shred') target.armorShred = Math.min(8, (target.armorShred || 0) + 1);
    } else if (school === 'poison' || attacker.passiveId === 'plague_spread') {
      if (attacker.passiveTier >= 1) {
        target.poisonStacks = Math.min(5, (target.poisonStacks || 0) + 1);
        target.armorShred = Math.min(8, (target.armorShred || 0) + 1);
      }
    } else if (school === 'lightning') {
      target.shockTimer = Math.max(target.shockTimer, isUlt ? 1.6 : 0.85);
      if (isUlt && !target.isPlazaBoss && Math.random() < 0.45) target.stunTimer = Math.max(target.stunTimer, 0.75);
    } else if (school === 'fighter' && !target.isPlazaBoss && (isUlt || (attacker.traits.includes('stun') && Math.random() < 0.22))) {
      target.stunTimer = Math.max(target.stunTimer, 0.85);
    }

    if (!isUlt && !skipImpactFx) {
      spawnElementalImpact(lanePlayer, target.x, target.y - 6, school, isCrit || mult >= 2 ? 1.2 : 0.85);
      if (lanePlayer.isHuman) {
        if (isCrit || mult >= 2.0) sfx.critHit(mult >= 2.0, hitPan);
        else sfx.elementHit(school, false, hitPan);
      }
    }

    if ((attacker.skillId === 'leaf_vamp' || attacker.skillId === 'berserk_roar' || attacker.traits.includes('regen')) && attacker.hp > 0 && dmg > 0) {
      const ratio = attacker.skillId === 'leaf_vamp' ? 0.35 : 0.25;
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(dmg * ratio));
    }

    if (lanePlayer.floatTexts.length < 30 && dmg > 0) {
      if (mult >= 2.0 && (isUlt || Math.random() < 0.55)) {
        this._addFloat(lanePlayer, target.x, target.y - 16, `克制 -${dmg}!`, '#ffd98a', true);
      } else if (isCrit) {
        this._addFloat(lanePlayer, target.x, target.y - 16, `暴击 -${dmg}`, '#ff9f1c', true);
      } else if (isUlt || target.isPlazaBoss || Math.random() < 0.28) {
        this._addFloat(lanePlayer, target.x, target.y - 10, `-${dmg}`, target.side === 'enemy' ? '#f5f8fc' : '#ff8c8c', isUlt);
      }
    }

    if (isAoe && !isUlt) {
      const targetArmy = target.side === 'ally' ? lanePlayer.clones : lanePlayer.enemies;
      for (const other of targetArmy) {
        if (other !== target && other.hp > 0 && Math.hypot(other.x - target.x, other.y - target.y) <= 72) {
          const splash = Math.round(Math.max(1, dmg) * 0.55);
          other.hp -= splash;
          other.hitFlash = 0.08;
          other.lastAttacker = attacker;
          this._recordDamage(lanePlayer, attacker, splash);
          if (school === 'ice') other.slowTimer = Math.max(other.slowTimer, 1.6);
          if (school === 'fire' || school === 'dragon') other.burnTimer = Math.max(other.burnTimer, 1.8);
          if (school === 'lightning') other.shockTimer = Math.max(other.shockTimer, 0.8);
        }
      }
    }
  }

  _cleanupDead(lanePlayer, myArmy, foes, side) {
    for (let i = myArmy.length - 1; i >= 0; i--) {
      const u = myArmy[i];
      if (u.hp > 0) continue;
      if (!u.leaked) {
        if (u.traits.includes('revive') && !u.revived && !u.isPlazaBoss) {
          u.revived = true;
          u.hp = Math.round(u.maxHp * 0.7);
          u.freezeTimer = 0;
          u.stunTimer = 0;
          pushVfx(lanePlayer, { kind: 'pillar', x: u.x, y: u.y, color: '#7ef2a6', width: 32, life: 0.45, maxLife: 0.45 });
          pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 44, color: '#7ef2a6', life: 0.45, maxLife: 0.45, lineWidth: 3 });
          this._addFloat(lanePlayer, u.x, u.y - 18, '✦ 涅槃重生!', '#7ef2a6', true);
          continue;
        }

        const killer = u.lastAttacker;
        const uDef = UNITS[u.typeId];

        if (side === 'enemy' && uDef) {
          this._recordKill(lanePlayer, killer);
          if (u.isPlazaBoss) {
            const reward = u.goldReward || 650;
            lanePlayer.gold += reward;
            spawnMegaBurst(lanePlayer, u.x, u.y);
            if (lanePlayer.isHuman) {
              this.bossesSlain++;
              const deathPan = Math.max(-0.65, Math.min(0.65, (u.x - 300) / 240));
              sfx.unitDefeat(true, deathPan);
              if (this.cb.onShake) this.cb.onShake(9);
              let bonusStr = '';
              if ((u.bossTier || 1) % 2 === 0) {
                const rid = RELIC_EXCLUSIVES[(Math.floor((u.bossTier || 2) / 2) - 1) % RELIC_EXCLUSIVES.length];
                if (rid && UNITS[rid]) {
                  lanePlayer.pendingEggUnits.push(rid);
                  bonusStr = ` + 掉落限定【${UNITS[rid].name}】`;
                }
              }
              this._addFloat(lanePlayer, u.x, u.y - 28, `🏆 斩杀霸主 +${reward}G!`, '#ffe066', true);
              this._broadcast(`🏆 成功守住！【${u.title || uDef.name}】被你的军团斩杀，赢得 +${reward}G${bonusStr}！`);
            }
          } else {
            const cap = 110 + this.wave * 26;
            if (lanePlayer.isHuman) {
              sfx.unitDefeat(false, Math.max(-0.65, Math.min(0.65, (u.x - 300) / 240)));
            }
            if (lanePlayer.waveBountyEarned < cap) {
              const bounty = uDef.isMega ? 24 : (uDef.isMaxNormal ? 12 : (uDef.stage >= 2 ? 6 : 3));
              lanePlayer.gold += bounty;
              lanePlayer.waveBountyEarned += bounty;
              if (lanePlayer.isHuman) {
                if (lanePlayer.floatTexts.length < 28 && (bounty >= 5 || Math.random() < 0.42)) {
                  this._addFloat(lanePlayer, u.x, u.y - 20, `+${bounty}G`, '#ffe082', bounty >= 10);
                }
                if (Math.random() < 0.35) sfx.coin();
              }
            }
          }
        }

        if (killer && killer.hp > 0 && killer.passiveTier >= 1) {
          if (killer.passiveId === 'blade_frenzy') {
            killer.atkTimer = Math.min(killer.atkTimer, 0.06);
            killer.energy = Math.min(killer.maxEnergy, (killer.energy || 0) + 28);
            killer.frenzyTimer = 2.6;
            killer.passiveFlash = 1.0;
            const cleaveR = 72 + killer.passiveTier * 18;
            pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: cleaveR, color: '#fb7185', life: 0.3, maxLife: 0.3, lineWidth: 2.6 });
            for (const other of myArmy) {
              if (other !== u && other.hp > 0 && Math.hypot(other.x - u.x, other.y - u.y) <= cleaveR) {
                const cDmg = Math.round(killer.dmg * (0.45 + killer.passiveTier * 0.15));
                other.hp -= cDmg;
                other.hitFlash = 0.09;
                other.lastAttacker = killer;
                this._recordDamage(lanePlayer, killer, cDmg);
              }
            }
          }
          if (killer.passiveId === 'global_burn' && killer.passiveTier >= 3 && u.burnTimer > 0) {
            const bRad = 96;
            pushVfx(lanePlayer, { kind: 'fire_burst', x: u.x, y: u.y, r: bRad, life: 0.36, maxLife: 0.36 });
            for (const other of myArmy) {
              if (other !== u && other.hp > 0 && Math.hypot(other.x - u.x, other.y - u.y) <= bRad) {
                const eDmg = Math.round(killer.dmg * 0.55);
                other.hp -= eDmg;
                other.burnTimer = Math.max(other.burnTimer, 2.5);
                other.lastAttacker = killer;
                this._recordDamage(lanePlayer, killer, eDmg);
              }
            }
          }
        }

        if ((u.poisonStacks || 0) > 0) {
          const pRad = 92;
          pushVfx(lanePlayer, { kind: 'poison_cloud', x: u.x, y: u.y, r: pRad, life: 0.55, maxLife: 0.55 });
          for (const other of myArmy) {
            if (other !== u && other.hp > 0 && Math.hypot(other.x - u.x, other.y - u.y) <= pRad) {
              const pBlast = Math.max(18, Math.round(u.maxHp * 0.24));
              other.hp -= pBlast;
              other.poisonStacks = Math.min(5, (other.poisonStacks || 0) + 2);
              other.lastAttacker = killer;
              this._recordDamage(lanePlayer, killer, pBlast);
            }
          }
        }

        if ((u.freezeTimer || 0) > 0 && foes.some(f => f.hp > 0 && f.passiveId === 'frost_aura' && f.passiveTier >= 2)) {
          const sRad = 90;
          spawnFreezeSnap(lanePlayer, u.x, u.y, 1.3);
          for (const other of myArmy) {
            if (other !== u && other.hp > 0 && Math.hypot(other.x - u.x, other.y - u.y) <= sRad) {
              const sBlast = Math.max(20, Math.round(u.maxHp * 0.22));
              other.hp -= sBlast;
              other.slowTimer = Math.max(other.slowTimer, 2.0);
              other.lastAttacker = killer;
              this._recordDamage(lanePlayer, killer, sBlast);
            }
          }
        }

        if (u.traits.includes('explode')) {
          const blastDmg = Math.round(u.maxHp * 0.48 + u.dmg * 4.5);
          const nearFoes = foes.filter(f => f.hp > 0 && Math.hypot(f.x - u.x, f.y - u.y) <= 122);
          pushVfx(lanePlayer, { kind: 'scorch', x: u.x, y: u.y + 8, r: 80, color: '#ff551a', life: 2.0, maxLife: 2.0 });
          pushVfx(lanePlayer, { kind: 'ground_crack', x: u.x, y: u.y + 8, r: 76, seed: Math.random() * 10, life: 1.9, maxLife: 1.9 });
          pushVfx(lanePlayer, { kind: 'fire_burst', x: u.x, y: u.y, r: 108, life: 0.5, maxLife: 0.5 });
          pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 122, color: '#ff6b35', life: 0.52, maxLife: 0.52, lineWidth: 5 });
          if (u.school === 'lightning') spawnTeslaSpray(lanePlayer, u.x, u.y, nearFoes.slice(0, 6), 124, true);
          this._spawnSparks(lanePlayer, u.x, u.y, '#ffe066', 14);
          if (lanePlayer.isHuman) {
            sfx.boom(Math.max(-0.65, Math.min(0.65, (u.x - 300) / 240)));
            if (this.cb.onShake) this.cb.onShake(10);
            this._addFloat(lanePlayer, u.x, u.y - 24, `💥 核爆 -${blastDmg}`, '#ff7847', true);
          }
          for (const f of nearFoes) {
            f.hp -= blastDmg;
            f.hitFlash = 0.16;
            if (!f.isPlazaBoss) f.stunTimer = Math.max(f.stunTimer, 0.85);
            f.lastAttacker = u;
            this._recordDamage(lanePlayer, u, blastDmg);
          }
        } else if ((u.freezeTimer || 0) > 0 || (u.slowTimer || 0) > 0) {
          spawnFreezeSnap(lanePlayer, u.x, u.y - 6, 1.15);
        } else if ((u.burnTimer || 0) > 0) {
          spawnElementalImpact(lanePlayer, u.x, u.y - 6, 'fire', 1.15);
        } else if (lanePlayer.vfx.length < 110) {
          const dEl = ELEMENTS[uDef?.def] || ELEMENTS.normal;
          pushVfx(lanePlayer, { kind: 'ring', x: u.x, y: u.y, r: 28, color: dEl.color, life: 0.28, maxLife: 0.28, lineWidth: 2 });
          this._spawnSparks(lanePlayer, u.x, u.y - 6, dEl.color, 5);
        }
      }
      myArmy.splice(i, 1);
    }
  }

  _endWaveBattle() {
    let mvpText = '';
    let bestName = null;
    let bestScore = 0;
    let bestStat = null;
    for (const [name, st] of this.human.waveStats.entries()) {
      const score = st.dmg + st.kills * 180;
      if (score > bestScore) {
        bestScore = score;
        bestName = name;
        bestStat = st;
      }
    }
    if (bestName && bestStat) {
      mvpText = ` · 🏆 MVP【${bestName}】${bestStat.kills}杀/${bestStat.dmg.toLocaleString()}伤`;
    }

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

      while (p.pendingEggUnits.length > 0) {
        const rid = p.pendingEggUnits.shift();
        this._addOwnedUnit(p, rid, UNITS[rid]?.catchCost || 25);
      }

      const underCap = this.wave <= this.incomeCapWave;
      const incomeScale = Math.min(10, 0.75 + this.wave * 0.55);
      const waveIncome = Math.round(this.config.income * incomeScale);
      if (underCap) p.gold += waveIncome;

      let cleanBonus = 0;
      if ((p.leakedThisWave || 0) === 0 && p.owned.length > 0) {
        p.cleanStreak = (p.cleanStreak || 0) + 1;
        cleanBonus = 15 + Math.min(20, p.cleanStreak * 5);
        p.gold += cleanBonus;
        if (p.isHuman) p._lastCleanBonus = cleanBonus;
      } else {
        p.cleanStreak = 0;
        if (p.isHuman) p._lastCleanBonus = 0;
      }

      const interest = Math.floor((p.gold * this.interestPct) / 100);
      p.gold += interest;
      if (p.isHuman) this.totalInterestEarned += interest;

      this._spawnWildsForPlayer(p, 3, false);
    }

    const alivePlayers = this.players.filter(p => !p.dead);
    if (this.human.dead) {
      this.phase = 'gameover';
      sfx.defeatToll();
      if (this.cb.onGameOver) this.cb.onGameOver(false, alivePlayers.length + 1);
      return;
    }
    if (this.config.mode !== 'survival' && alivePlayers.length <= 1) {
      this.phase = 'gameover';
      sfx.victoryFanfare();
      if (this.cb.onGameOver) this.cb.onGameOver(true, 1);
      return;
    }

    const humanCleanBonus = this.human._lastCleanBonus || 0;
    this.human._lastCleanBonus = 0;
    if (humanCleanBonus > 0) {
      sfx.perfectDefense();
    }

    this.wave++;
    this.phase = 'prep';
    this.timer = this.wavePrepSec;

    // Rotate MEGA Altar (all 7 stone pedestals full, rotating THIS match's 8 random cores!)
    if (this.config.megaAltar) this._rotateMegaAltar();
    // Spawn a fresh hidden Mystic Egg somewhere across the 10 lanes or Central Plaza!
    if (this.config.hunt) this._spawnMysticEgg();

    // Starting Wave 10, every single wave manifests a gradually stronger Boss on the Central Plaza Hexagram!
    let bossPreparedNow = false;
    if (this.wave >= this.bossUnlockWave) {
      this._preparePlazaBoss(this.wave - this.bossUnlockWave + 1);
      bossPreparedNow = true;
    }

    for (const p of this.players) {
      if (!p.isHuman && !p.dead) this._runAIPrep(p, false);
    }

    if (!bossPreparedNow) {
      const settledWave = this.wave - 1;
      const settledIncome = Math.round(this.config.income * Math.min(10, 0.75 + settledWave * 0.55));
      const incomeMsg = settledWave <= this.incomeCapWave
        ? `+${settledIncome}G`
        : `停薪期`;
      const cleanMsg = humanCleanBonus > 0 ? ` · 🛡完美防守+${humanCleanBonus}G` : '';
      const eggMsg = this.config.hunt ? ' · 神秘灵蛋已藏匿全图' : '';
      const bossHint = this.wave === this.bossUnlockWave - 1 ? ' · 下波起魔窟霸主降临!' : '';
      this._broadcast(`✔ 第${this.wave - 1}波结算 ${incomeMsg}${cleanMsg} · 7座石台已轮换${eggMsg}${bossHint}${mvpText}`);
    }

    if (this.cb.onPhaseChange) this.cb.onPhaseChange('prep');
    if (this.cb.onHudDirty) this.cb.onHudDirty();
  }

  _runAIPrep(p, isOpening) {
    // Unhurried slow-burn AI playstyles so early waves feel calm & gradual, building steadily toward Wave 10–25+ showdowns!
    const style = p.idx % 3;
    const baseOpen = style === 0 ? randInt(3, 4) : (style === 1 ? randInt(4, 5) : 3);
    const targetCount = Math.min(16, isOpening ? baseOpen : Math.min(16, 4 + Math.floor(this.wave * 0.58)));

    const catchReserve = isOpening ? Math.floor(p.gold * 0.58) : (this.wave <= 6 ? 160 : 50);
    let safety = 0;
    while (p.owned.length < targetCount && p.wilds.length > 0 && safety < 16) {
      safety++;
      let bestIdx = -1;
      let bestScore = -1;
      for (let wi = 0; wi < p.wilds.length; wi++) {
        const d = UNITS[p.wilds[wi].typeId];
        if (!d) continue;
        if (d.legendary && (p.hasLegendary || isOpening || this.wave < 7)) continue;
        if (p.gold - d.catchCost < catchReserve) continue;
        let sc = 10 + (this.isFamilyMegaEligible(d.family) ? 16 : 0) + (d.traits?.includes('aoe') ? 6 : 0) + (d.semiLegendary ? 12 : 0) + (d.legendary ? 22 : 0);
        sc += Math.random() * 7;
        if (sc > bestScore) { bestScore = sc; bestIdx = wi; }
      }
      if (bestIdx < 0) break;
      const w = p.wilds[bestIdx];
      const d = UNITS[w.typeId];
      p.wilds.splice(bestIdx, 1);
      if (randInt(1, 100) <= d.catchRate) {
        p.gold -= d.catchCost;
        if (d.legendary) p.hasLegendary = true;
        this._addOwnedUnit(p, w.typeId, d.catchCost);
      }
    }

    const altarNeedIds = new Set(this.megaOffers.filter(Boolean).map(o => o.needId));
    const maxEvoOps = isOpening ? 0 : Math.min(10, 1 + Math.floor(this.wave * 0.55));
    const maxAllowedStage = this.wave <= 6 ? 2 : 3;
    const reservePct = isOpening
      ? 0.58
      : (this.wave < 7 ? (style === 2 ? 0.40 : 0.30) : (this.wave < 13 ? 0.20 : 0.08));
    const reserve = Math.floor(p.gold * reservePct);

    let evoGuard = 0;
    while (p.gold > reserve && evoGuard < maxEvoOps) {
      evoGuard++;
      const upgradable = p.owned
        .map(u => {
          const d = UNITS[u.typeId];
          const nid = d?.next?.[0];
          const nd = nid ? UNITS[nid] : null;
          if (!nd || nd.isMega || nd.stage > maxAllowedStage) return null;
          if (p.gold - nd.cost < reserve) return null;
          let prio = nd.stage === 2 ? 42 : (this.wave >= 8 ? 50 : 14);
          if (nd.isMaxNormal && altarNeedIds.has(nd.id)) prio += 65;
          if (this.isFamilyMegaEligible(d.family)) prio += 28;
          if (d.legendary || d.semiLegendary) prio += 22;
          if (style === 0 && nd.stage === 3) prio += 14;
          return { u, nid, nd, prio: prio + Math.random() * 8 };
        })
        .filter(Boolean)
        .sort((a, b) => b.prio - a.prio);
      if (upgradable.length === 0) break;
      const pick = upgradable[0];
      p.gold -= pick.nd.cost;
      pick.u.invested += pick.nd.cost;
      pick.u.typeId = pick.nid;
      pick.u.maxHp = this._calcMaxHp(p, pick.nd);
      pick.u.hp = pick.u.maxHp;
    }

    // AI STRICTLY follows the exact same 7-pedestal MEGA Altar rule (staggered naturally across Wave 10+, capped at 3 MEGAs per AI!)
    const aiMegaCount = p.owned.filter(u => UNITS[u.typeId]?.isMega).length;
    if (this.config.megaAltar && this.wave >= 10 && ((this.wave + p.idx) % 3 === 0) && aiMegaCount < 3 && this.megaOffers.length > 0) {
      let claimedThisWave = 0;
      for (const offer of this.megaOffers) {
        if (!offer || claimedThisWave >= 1) break;
        const match = this.findMaxedMatchForAltar(p, offer.needId);
        if (match && UNITS[offer.megaId]) {
          const md = UNITS[offer.megaId];
          match.typeId = md.id;
          match.invested = Math.max(match.invested, md.cost);
          match.maxHp = this._calcMaxHp(p, md);
          match.hp = match.maxHp;
          claimedThisWave++;
        }
      }
    }

    this._tidyFormationQuiet(p);
  }

  _addFloat(player, x, y, text, color, big = false) {
    player.floatTexts.push({ x, y, text, color, big, life: big ? 1.15 : 0.8 });
  }

  _broadcast(msg) {
    if (this.cb.onBroadcast) this.cb.onBroadcast(msg);
  }
}
