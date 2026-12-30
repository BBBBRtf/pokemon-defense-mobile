// 100% Original Dark-Fantasy Roster & PC-Paced Tactical Rules
// 《暗渊灵契 · 遗迹决斗》 ABYSSAL PACT: RELIC DUEL
// 38 Original Creature Families · Low-Cost Catch-All Opening · Stage-2 Awakened Passives · Strict Max-Level MEGA Evolution!

export const ELEMENTS = {
  normal:    { key: 'normal',    zh: '荒兽', color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.22)', icon: '🐾' },
  lightning: { key: 'lightning', zh: '雷霆', color: '#ffe14d', bg: 'rgba(255, 225, 77, 0.2)',   icon: '⚡' },
  water:     { key: 'water',     zh: '霜水', color: '#4cc9ff', bg: 'rgba(76, 201, 255, 0.2)',   icon: '❄️' },
  fire:      { key: 'fire',      zh: '烈焰', color: '#ff6b35', bg: 'rgba(255, 107, 53, 0.22)',  icon: '🔥' },
  grass:     { key: 'grass',     zh: '翠毒', color: '#4ad66d', bg: 'rgba(74, 214, 109, 0.2)',   icon: '🌿' },
  psychic:   { key: 'psychic',   zh: '虚空', color: '#c77dff', bg: 'rgba(199, 125, 255, 0.22)', icon: '👁' },
  fighter:   { key: 'fighter',   zh: '岩钢', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.22)',  icon: '✊' },
  dragon:    { key: 'dragon',    zh: '太古龙', color: '#ff9500', bg: 'rgba(255, 149, 0, 0.24)', icon: '🐉' },
};

// Classic 7-Element Cyclic Counter Matrix (200% strong / 50% weak) + Dragon Armor!
export const ELEMENT_CYCLE = ['normal', 'lightning', 'water', 'fire', 'grass', 'psychic', 'fighter'];

const COUNTER_MAP = {
  normal:    { strong: 'lightning', weak: 'fighter' },
  lightning: { strong: 'water',     weak: 'normal' },
  water:     { strong: 'fire',      weak: 'lightning' },
  fire:      { strong: 'grass',     weak: 'water' },
  grass:     { strong: 'psychic',   weak: 'fire' },
  psychic:   { strong: 'fighter',   weak: 'grass' },
  fighter:   { strong: 'normal',    weak: 'psychic' },
};

export function getTypeMultiplier(atkEl, defEl) {
  if (defEl === 'dragon') {
    if (atkEl === 'water') return 1.35;
    if (atkEl === 'fire') return 0.72;
    return 1.0;
  }
  const c = COUNTER_MAP[atkEl];
  if (!c) return 1.0;
  if (c.strong === defEl) return 2.0;
  if (c.weak === defEl) return 0.5;
  return 1.0;
}

export const ROW_INFO = {
  front: { key: 'front', label: '推荐前排', short: '前排', color: '#60a5fa', icon: '🛡️' },
  mid:   { key: 'mid',   label: '推荐中排', short: '中排', color: '#fbbf24', icon: '⚔' },
  back:  { key: 'back',  label: '推荐后排', short: '后排', color: '#c084fc', icon: '🏹' },
};

export const PASSIVE_INFO = {
  global_burn: {
    id: 'global_burn',
    icon: '🔥',
    name: '焚世焦热',
    color: '#ff7b29',
    short: '全场灼烧·焚灭低级敌军',
    desc: '持续向全场所有敌人降下烈焰灼烧波，对低等级敌人造成2.8倍焚灭伤害，小怪开场直接烧成灰！',
  },
  chain_storm: {
    id: 'chain_storm',
    icon: '⚡',
    name: '高压雷暴',
    color: '#ffe14d',
    short: '全屏落雷·多段连锁电弧',
    desc: '周期召唤高压天雷轰击周围与低血敌军并附带麻痹，普攻电弧数量大幅飙升！',
  },
  frost_aura: {
    id: 'frost_aura',
    icon: '❄️',
    name: '绝对零度域',
    color: '#6ce5ff',
    short: '寒冰领域·碎冰范围爆裂',
    desc: '持续散发极寒光环冰伤减速敌群，受击反冻目标；被冰封的敌人阵亡时会引发范围碎冰爆裂！',
  },
  plague_spread: {
    id: 'plague_spread',
    icon: '☠',
    name: '瘟疫连锁',
    color: '#a855f7',
    short: '剧毒爆破·亡语全群传染',
    desc: '剧毒与嗜血攻击叠层破甲，中毒敌军阵亡瞬间引爆剧毒新星，连锁炸穿周围杂兵！',
  },
  gravity_crush: {
    id: 'gravity_crush',
    icon: '👁',
    name: '虚空坍缩',
    color: '#d946ef',
    short: '引力聚怪·残血虚空湮灭',
    desc: '周期触发暗紫引力坍缩，拉扯聚拢敌军并削减护甲，直接湮灭残血低级敌军！',
  },
  quake_aftershock: {
    id: 'quake_aftershock',
    icon: '✊',
    name: '震地金身',
    color: '#f59e0b',
    short: '定时震地眩晕·刷新护盾',
    desc: '周期震裂大地对范围敌军造成高额震荡伤与眩晕，并自动为自身补充黄金护盾！',
  },
  blade_frenzy: {
    id: 'blade_frenzy',
    icon: '⚔',
    name: '猎杀狂潮',
    color: '#fb7185',
    short: '击杀刷新攻速·连斩收割',
    desc: '每次击杀敌军立刻刷新攻击冷却并爆发狂暴斩击波，越杀越快一路清场收割！',
  },
  sanctuary_pulse: {
    id: 'sanctuary_pulse',
    icon: '💚',
    name: '圣泉潮涌',
    color: '#4ade80',
    short: '群体回血脉冲·怒涛震退',
    desc: '周期释放生命潮涌脉冲，群体治疗友军的同时震伤并击退逼近的敌军！',
  },
  // === Restrained Supporting-Troop Passives (balanced, capped, non-bloated!) ===
  team_haste_burst: {
    id: 'team_haste_burst',
    icon: '💨',
    name: '疾风号角',
    color: '#38bdf8',
    short: '战中3秒全员提速+15%',
    desc: '2阶解锁：战斗中每7秒发出号角，令全体友军攻速小幅提升15%（满级20%），持续3秒（同类不叠加）。',
  },
  team_atk_aura: {
    id: 'team_atk_aura',
    icon: '🚩',
    name: '战吼鼓舞',
    color: '#f59e0b',
    short: '全员微幅加攻+6%',
    desc: '2阶解锁：存活时小幅鼓舞全队攻击力+6%（满级+9%，全队此类光环上限封顶+12%）。',
  },
  team_armor_aura: {
    id: 'team_armor_aura',
    icon: '🛡️',
    name: '铁壁阵型',
    color: '#94a3b8',
    short: '全员微幅加甲+2',
    desc: '2阶解锁：存活时稳固防线，令全体友军护甲微幅+2（满级+3，全队封顶+4）。',
  },
  single_mend: {
    id: 'single_mend',
    icon: '🌿',
    name: '微光疗愈',
    color: '#4ade80',
    short: '定时单体小额回血',
    desc: '2阶解锁：每3.5秒为血量最低的一名友军回复7%生命（满级10%），温和稳住前排血线。',
  },
  light_debuff: {
    id: 'light_debuff',
    icon: '🔻',
    name: '蚀甲牵制',
    color: '#60a5fa',
    short: '普攻轻减速·微破甲',
    desc: '2阶解锁：普攻命中目标时附加短时减速并削弱1~2点护甲，协助主力点杀高甲前排。',
  },
  plain_troop: {
    id: 'plain_troop',
    icon: '⚔',
    name: '常规战兵',
    color: '#cbd5e1',
    short: '无光环·纯面板与克制作战',
    desc: '普普通通的扎实战兵，不带团队属性光环或全屏技能，依靠稳定面板、站位分工与8系200%克制扛线输出。',
  },
};

export const TRAIT_LABELS = {
  aoe: '群攻',
  slow: '减速',
  freeze: '冰封',
  burn: '灼烧',
  stun: '眩晕',
  crit: '暴击',
  evade: '闪避',
  regen: '自愈',
  revive: '重生',
  explode: '自爆',
  aura_atk: '攻速光环',
  aura_def: '破甲光环',
  heal: '治疗',
  shield: '护盾',
  blink: '瞬移切后',
  thorns: '反伤',
  push: '击退',
  pierce: '穿甲',
};

// Map every sprite to its biological/mechanical Canvas 2D skeletal-mesh animation rig!
export const SPRITE_ANIM_STYLE = {
  // Winged fliers & dragons (3-slice horizontal wing-flapping decomposition + soaring lift!)
  frost_phoenix: 'winged',
  flame_phoenix: 'winged',
  storm_roc: 'winged',
  sky_hawk: 'winged',
  inferno_wyrm: 'winged',
  thunder_drake: 'winged',
  emerald_wyrm: 'winged',
  stone_wyvern: 'winged',
  astral_dragon: 'winged',
  chrono_dragon: 'winged',
  // Ethereal flames / mages / ghosts (6-slice vertical flame/robe wave + levitation!)
  ash_imp: 'flame_float',
  void_wraith: 'flame_float',
  astral_mage: 'flame_float',
  void_sovereign: 'flame_float',
  eclipse_overlord: 'flame_float',
  bloom_spirit: 'flame_float',
  abyss_siren: 'flame_float',
  // Levitating mechanical / arcane orbs & coils (hover + magnetic wobble + orbiting arcs!)
  mag_coil: 'mech_float',
  arc_overlord: 'mech_float',
  volt_orb: 'mech_float',
  plasma_mine: 'mech_float',
  storm_totem: 'mech_float',
  permafrost_fortress: 'mech_float',
  // Serpents & leviathans (6-slice sinusoidal S-curve spine slither!)
  venom_hydra: 'serpent',
  leviathan_serpent: 'serpent',
  aurora_serpent: 'serpent',
  steel_serpent: 'serpent',
  sand_wyrm: 'serpent',
  abyss_orca: 'serpent',
  // Quadruped beasts & hunters (grounded paws + chest heave + tail wave + bounding gallop!)
  ember_hound: 'quadruped',
  cinder_fox: 'quadruped',
  inferno_lion: 'quadruped',
  ember_drake: 'quadruped',
  fang_wolf: 'quadruped',
  spark_lynx: 'quadruped',
  volt_wolf: 'quadruped',
  glacial_wolf: 'quadruped',
  glacier_drake: 'quadruped',
  blade_mantis: 'quadruped',
  venom_scorpion: 'quadruped',
  verdant_lord: 'quadruped',
  forge_knight: 'quadruped',
  // Heavy titans, golems & armored tanks (rooted feet + massive chest breath + heavy stomp!)
  frost_golem: 'heavy',
  magma_brute: 'heavy',
  thorn_ent: 'heavy',
  ancient_treant: 'heavy',
  iron_titan: 'heavy',
  quake_colossus: 'heavy',
  steel_behemoth: 'heavy',
  obsidian_god: 'heavy',
  war_bear: 'heavy',
  tide_crab: 'heavy',
  tide_turtle: 'heavy',
  tidal_warden: 'heavy',
  corrosive_maw: 'heavy',
  harvester_golem: 'heavy',
  // Fast martial artists & shadow assassins (fighting stance bounce + rapid dash lean!)
  fist_monk: 'agile',
  shadow_blade: 'agile',
};

// Dynamic Per-Match MEGA Pool:
// Every new match randomly selects STRICTLY 8 unique MEGA cores from these 31 iconic candidates
// (2 Lv.1 cores + 1 Semi-Mythic + 1 Mythic per element across all 7 elements + 3 hidden Egg Relics),
// so every single game plays differently while keeping MEGA strictly capped at 8 per match!
export const MATCH_MEGA_COUNT = 8;

export const MEGA_CANDIDATE_FAMILIES = new Set([
  // 1. Fire (烈焰)
  'ash_imp', 'ember_hound', 'flame_phoenix', 'inferno_wyrm',
  // 2. Lightning (雷霆)
  'mag_coil', 'spark_lynx', 'thunder_drake', 'storm_roc',
  // 3. Water (霜水)
  'frost_golem', 'glacier_drake', 'glacial_wolf', 'frost_phoenix',
  // 4. Grass (翠毒)
  'thorn_ent', 'venom_hydra', 'emerald_wyrm', 'verdant_lord',
  // 5. Psychic (虚空)
  'void_wraith', 'astral_mage', 'astral_dragon', 'void_sovereign',
  // 6. Fighter (岩钢)
  'iron_titan', 'steel_behemoth', 'steel_serpent', 'obsidian_god',
  // 7. Normal (荒兽)
  'stone_wyvern', 'war_bear', 'aurora_serpent', 'chrono_dragon',
  // 8. Hidden Egg Relics (秘境寻蛋限定)
  'corrosive_maw', 'plasma_mine', 'eclipse_overlord',
]);

// Backwards-compatible alias for static checks
export const MEGA_ELIGIBLE_FAMILIES = MEGA_CANDIDATE_FAMILIES;

// Restrained Role Distribution for Supporting Lv.1 Troops ("小兵小将"):
// - Only 2 troops trigger brief 3s team haste bursts during battle (non-stacking)
// - Only 2 troops grant a tiny capped team ATK aura (+6%/+9%, team max +12%)
// - Only 1 troop grants a tiny capped team Armor aura (+2/+3, team max +4)
// - 1 modest single-target healer + 3 light single-target slow/sunder debuffers
// - 12 completely straightforward plain troops ("普普通通的扎实战兵") with NO buffs or global nukes!
export const TROOP_PASSIVE_OVERRIDES = {
  // Brief 3s team haste burst during combat (2)
  spark_lynx: 'team_haste_burst',
  sky_hawk: 'team_haste_burst',
  // Small capped team ATK aura (2)
  war_bear: 'team_atk_aura',
  storm_totem: 'team_atk_aura',
  // Small capped team Armor aura (1)
  steel_behemoth: 'team_armor_aura',
  // Modest single-target healer (1)
  bloom_spirit: 'single_mend',
  // Light single-target debuffers (3)
  glacier_drake: 'light_debuff',
  sand_wyrm: 'light_debuff',
  abyss_siren: 'light_debuff',
  // Straightforward plain troops — pure stats, roles & 200% elemental counters (12)
  cinder_fox: 'plain_troop',
  ember_hound: 'plain_troop',
  magma_brute: 'plain_troop',
  volt_orb: 'plain_troop',
  tide_crab: 'plain_troop',
  venom_hydra: 'plain_troop',
  blade_mantis: 'plain_troop',
  astral_mage: 'plain_troop',
  mind_eye: 'plain_troop',
  shadow_blade: 'plain_troop',
  fist_monk: 'plain_troop',
  fang_wolf: 'plain_troop',
};

// Compact family builder -> generates PC-paced low-cost Lv.1 wilds, Stage-2 awakened passives,
// Lv.100 MAX forms, and strictly curated + MAX-gated MEGA evolutions!
function buildRoster() {
  const units = {};
  const wildPools = {
    normal: [], lightning: [], water: [], fire: [], grass: [], psychic: [], fighter: [],
  };
  const legendaries = [];
  const semiLegendaries = [];
  const relicExclusives = [];

  function addFamily(cfg) {
    const normalCount = cfg.stages.length;
    const ids = cfg.stages.map((_, i) => `${cfg.family}_${i + 1}`);
    const canMega = Boolean(cfg.mega && MEGA_ELIGIBLE_FAMILIES.has(cfg.family));
    const megaId = canMega ? `${cfg.family}_mega` : null;
    const overridePid = TROOP_PASSIVE_OVERRIDES[cfg.family];
    const effectivePassiveId = overridePid || cfg.passiveId;
    const pInfo = PASSIVE_INFO[effectivePassiveId] || PASSIVE_INFO.plain_troop;

    const registerUnit = (id, st, stageNum, isMega) => {
      const isMaxNormal = !isMega && stageNum === normalCount;
      const next = (!isMega && stageNum < normalCount) ? [ids[stageNum]] : [];
      const hp = st.hp;
      const dmg = st.dmg;
      const cd = st.cd ?? cfg.cd;
      const catchRate = isMega ? 0 : (cfg.semiLegendary ? 35 : 100);

      // Awakened Passive Tier:
      // - Plain troops have passiveTier = 0 (honest stats, no hidden passive bloat)
      // - Normal Lv.1 Stage 1 starts at tier 0 (unawakened! Evolving to Stage 2 unlocks its passive!)
      // - Semi-mythic / Mythic / Relic Stage 1 starts at tier 1 (already awakened elite)
      // - Lv.100 MAX normal form has tier 2 (upgraded passive)
      // - MEGA Lv.120 has tier 3 (godlike supercharged passive!)
      let passiveTier = 0;
      if (effectivePassiveId === 'plain_troop') passiveTier = 0;
      else if (isMega) passiveTier = 3;
      else if (isMaxNormal) passiveTier = 2;
      else if (stageNum >= 2 || cfg.legendary || cfg.semiLegendary || cfg.relicOnly) passiveTier = 1;

      const rawTraits = st.traits || cfg.traits || [];
      const cleanTraits = overridePid
        ? rawTraits.filter(t => t !== 'aura_atk' && t !== 'aura_def')
        : rawTraits;

      const sp = st.sprite || cfg.sprite;
      units[id] = {
        id,
        family: cfg.family,
        stage: stageNum,
        maxStage: normalCount,
        isMaxNormal,
        isMega,
        megaId: isMaxNormal ? megaId : null,
        familyMegaId: megaId,
        familyMaxId: ids[normalCount - 1],
        name: st.name,
        en: st.en || cfg.family,
        sprite: sp,
        animStyle: st.animStyle || cfg.animStyle || SPRITE_ANIM_STYLE[sp] || 'quadruped',
        school: cfg.school || cfg.atk,
        atk: cfg.atk,
        def: st.def || cfg.def || cfg.atk,
        row: cfg.row,
        roleTag: isMega ? `MEGA·${cfg.roleTag}` : cfg.roleTag,
        skillId: cfg.skillId,
        skillName: isMega ? `超·${cfg.skillName}` : cfg.skillName,
        skillDesc: st.skillDesc || cfg.skillDesc,
        passiveId: effectivePassiveId,
        passiveName: pInfo.name,
        passiveIcon: pInfo.icon,
        passiveShort: pInfo.short,
        passiveDesc: pInfo.desc,
        passiveTier,
        lvl: st.lvl,
        hp,
        dmg,
        dps: Math.round(dmg / Math.max(0.22, cd)),
        armor: st.armor ?? cfg.armor ?? 2,
        range: st.range ?? cfg.range,
        cd,
        speed: st.speed ?? cfg.speed ?? 275,
        catchCost: st.catchCost ?? st.cost,
        catchRate,
        cost: st.cost,
        next,
        traits: cleanTraits,
        legendary: Boolean(cfg.legendary),
        semiLegendary: Boolean(cfg.semiLegendary),
        relicOnly: Boolean(cfg.relicOnly),
      };
    };

    cfg.stages.forEach((st, i) => registerUnit(ids[i], st, i + 1, false));
    if (cfg.mega && megaId) {
      registerUnit(megaId, cfg.mega, normalCount + 1, true);
    }

    const firstId = ids[0];
    if (cfg.legendary) {
      legendaries.push({ id: firstId, weight: cfg.weight || 10 });
    } else if (cfg.relicOnly) {
      relicExclusives.push(firstId);
    } else if (cfg.pool && wildPools[cfg.pool]) {
      const baseWeight = cfg.weight || 24;
      wildPools[cfg.pool].push({ id: firstId, weight: baseWeight });
      if (cfg.semiLegendary) semiLegendaries.push(firstId);
    }
    return ids;
  }

  // =========================================================================
  // 1. 🔥 烈焰系 (FIRE) — Iconic PC Fire Spirit Global Burn + 5 Fire Families!
  // =========================================================================
  addFamily({
    family: 'ash_imp', pool: 'fire', weight: 30, atk: 'fire', school: 'fire',
    row: 'mid', roleTag: '全场烧屏', skillId: 'burn_shred', passiveId: 'global_burn',
    skillName: '焚世焦热',
    skillDesc: '【经典火精灵】1阶廉价开局，升至2阶立刻觉醒全场灼烧被动！每0.7秒炙烤全图所有敌人，等级低的小怪直接被活活烧死！',
    range: 450, cd: 1.2, armor: 2, speed: 280, traits: ['burn', 'aoe', 'pierce'],
    stages: [
      { name: '烈焰火精灵', en: 'FlameSprite',   sprite: 'ash_imp',       lvl: 1,   hp: 240,  dmg: 22,  cost: 20,  catchCost: 20 },
      { name: '焚焰火灵王', en: 'InfernoSprite', sprite: 'ash_imp',       lvl: 35,  hp: 1050, dmg: 88,  cost: 150, armor: 4 },
      { name: '炽天炎灵帝', en: 'SolarSprite',   sprite: 'ash_imp',       lvl: 100, hp: 3400, dmg: 255, cost: 580, armor: 7 },
    ],
    mega: {
      name: 'MEGA·太阳神火灵', en: 'MegaSolarSprite', sprite: 'ash_imp', lvl: 120,
      hp: 8800, dmg: 640, cost: 1550, armor: 12, cd: 0.92,
      skillDesc: '【MEGA超级进化】永恒日冕天火笼罩全场！极速灼烧全图所有敌军并大幅融甲，被烧死的敌人会引爆连环炎爆！',
    },
  });

  addFamily({
    family: 'cinder_fox', pool: 'fire', weight: 26, atk: 'fire', school: 'fire',
    row: 'back', roleTag: '陨石焦烧', skillId: 'fire_meteor', passiveId: 'global_burn',
    skillName: '爆炎陨石',
    skillDesc: '后排烈焰火狐！升阶觉醒【焚世焦热】全场持续灼烧敌军，满能召唤炽焰陨石轰爆整片敌阵！',
    range: 510, cd: 1.26, armor: 1, speed: 290, traits: ['aoe', 'burn'],
    stages: [
      { name: '赤焰灵狐', en: 'CinderFox', sprite: 'cinder_fox', lvl: 1,   hp: 230,  dmg: 25,  cost: 22,  catchCost: 22 },
      { name: '炽尾妖狐', en: 'BlazeFox',  sprite: 'cinder_fox', lvl: 35,  hp: 980,  dmg: 94,  cost: 155 },
      { name: '九炎神狐', en: 'NineFlame', sprite: 'cinder_fox', lvl: 100, hp: 3150, dmg: 275, cost: 600, armor: 5 },
    ],
    mega: {
      name: 'MEGA·赤日九尾神', en: 'MegaNineFlame', sprite: 'cinder_fox', lvl: 120,
      hp: 8200, dmg: 685, cost: 1600, armor: 9, cd: 0.96,
      skillDesc: '【MEGA超级进化】九尾天火焚尽八荒！全场高额灼烧+双倍天降爆炎陨石轰碎敌方后排！',
    },
  });

  addFamily({
    family: 'ember_hound', pool: 'fire', atk: 'fire', school: 'fire',
    row: 'mid', roleTag: '扇形吐息', skillId: 'flame_breath', passiveId: 'global_burn',
    skillName: '烈焰扇息',
    skillDesc: '中前排火焰先锋！喷出宽幅烈焰吐息同时灼烧多目标，升阶觉醒【焚世焦热】全场炙烤清杂！',
    range: 255, cd: 1.2, armor: 3, speed: 305, traits: ['aoe', 'burn'],
    stages: [
      { name: '炎牙魔犬', en: 'EmberHound',  sprite: 'ember_hound',  lvl: 1,   hp: 310,  dmg: 24,  cost: 22,  catchCost: 22 },
      { name: '炼狱火狼', en: 'HellWolf',    sprite: 'ember_drake',  lvl: 35,  hp: 1220, dmg: 88,  cost: 155, armor: 5 },
      { name: '焚天炎狮', en: 'InfernoLion', sprite: 'inferno_lion', lvl: 100, hp: 3850, dmg: 258, cost: 600, armor: 8 },
    ],
    mega: {
      name: 'MEGA·炽日炎皇狮', en: 'MegaSolarLion', sprite: 'inferno_lion', lvl: 120,
      hp: 9600, dmg: 645, cost: 1600, armor: 13, cd: 0.94,
    },
  });

  addFamily({
    family: 'magma_brute', pool: 'fire', atk: 'fire', school: 'fire',
    row: 'front', roleTag: '熔岩火海', skillId: 'lava_pool', passiveId: 'quake_aftershock',
    skillName: '熔岩地火',
    skillDesc: '高血熔岩前排！脚下持续涌出沸腾岩浆池炙烤近战敌军，升阶觉醒【震地金身】定时震晕敌群并刷护盾！',
    range: 125, cd: 1.42, armor: 5, speed: 235, traits: ['burn', 'aoe', 'thorns'],
    stages: [
      { name: '熔岩魔怪', en: 'MagmaBrute',   sprite: 'magma_brute',  lvl: 1,   hp: 390,  dmg: 21,  cost: 24,  catchCost: 24 },
      { name: '焦岩巨像', en: 'VolcanicHulk', sprite: 'magma_brute',  lvl: 35,  hp: 1520, dmg: 76,  cost: 160, armor: 8 },
      { name: '火山熔核王',en: 'ForgeKnight', sprite: 'forge_knight', lvl: 100, hp: 4650, dmg: 222, cost: 620, armor: 13 },
    ],
    mega: {
      name: 'MEGA·炼狱熔核神', en: 'MegaForgeKnight', sprite: 'forge_knight', lvl: 120,
      hp: 11800, dmg: 555, cost: 1650, armor: 18, cd: 1.12,
    },
  });

  addFamily({
    family: 'flame_phoenix', pool: 'fire', weight: 10, semiLegendary: true,
    atk: 'fire', def: 'fire', school: 'fire',
    row: 'mid', roleTag: '稀有火凰', skillId: 'fire_meteor', passiveId: 'global_burn',
    skillName: '涅槃火雨',
    skillDesc: '稀有火系圣鸟（35%捕率）！天生觉醒全场【焚世焦热】与涅槃重生，阵亡复活并降下毁灭陨石！',
    range: 410, cd: 1.12, armor: 5, speed: 320, traits: ['revive', 'burn', 'aoe'],
    stages: [
      { name: '炽翼火凰', en: 'FlamePhoenix', sprite: 'flame_phoenix', lvl: 35,  hp: 1520, dmg: 116, cost: 110, catchCost: 110 },
      { name: '不死焚凰', en: 'SolarPhoenix', sprite: 'flame_phoenix', lvl: 100, hp: 4450, dmg: 315, cost: 580, armor: 9 },
    ],
    mega: {
      name: 'MEGA·永恒圣炎凰', en: 'MegaFlamePhoenix', sprite: 'flame_phoenix', lvl: 120,
      hp: 11200, dmg: 790, cost: 1750, armor: 14, cd: 0.88,
    },
  });

  addFamily({
    family: 'inferno_wyrm', legendary: true, atk: 'fire', def: 'dragon', school: 'dragon',
    row: 'mid', roleTag: '神兽龙焰', skillId: 'dragon_inferno', passiveId: 'global_burn',
    skillName: '灭世龙焰',
    skillDesc: '【太古神兽】真龙护甲+全场【焚世焦热】被动！宽幅赤金龙息横扫战场，焦土焚毁一切低阶军团！',
    range: 390, cd: 1.08, armor: 8, speed: 305, traits: ['aoe', 'burn'],
    stages: [
      { name: '炼狱炎龙', en: 'InfernoWyrm',   sprite: 'inferno_wyrm', lvl: 50,  hp: 3450, dmg: 235, cost: 500,  catchCost: 500 },
      { name: '灭世熔炎龙',en: 'CataclysmWyrm',sprite: 'inferno_wyrm', lvl: 100, hp: 8800, dmg: 565, cost: 1150, armor: 13 },
    ],
    mega: {
      name: 'MEGA·太古焚界龙皇', en: 'MegaInfernoWyrm', sprite: 'inferno_wyrm', lvl: 120,
      hp: 21500, dmg: 1380, cost: 2450, armor: 20, cd: 0.85,
    },
  });

  // =========================================================================
  // 2. ⚡ 雷霆系 (LIGHTNING) — 4 Wild Families + 1 Semi-Mythic + 1 Mythic
  // =========================================================================
  addFamily({
    family: 'mag_coil', pool: 'lightning', weight: 28, atk: 'lightning', school: 'lightning',
    row: 'mid', roleTag: '雷网群攻', skillId: 'tesla_spray', passiveId: 'chain_storm',
    skillName: '弧光雷网',
    skillDesc: '每次攻击向外放射多道连锁闪电！升阶觉醒【高压雷暴】被动，周期全屏落雷电穿整片低级阵型！',
    range: 345, cd: 1.28, armor: 3, speed: 260, traits: ['aoe'],
    stages: [
      { name: '磁暴魔偶', en: 'MagCoil',     sprite: 'mag_coil',     lvl: 1,   hp: 280,  dmg: 22,  cost: 24,  catchCost: 24 },
      { name: '弧光磁核', en: 'ArcCore',     sprite: 'mag_coil',     lvl: 35,  hp: 1160, dmg: 86,  cost: 160, armor: 5 },
      { name: '雷穹磁神', en: 'ArcOverlord', sprite: 'arc_overlord', lvl: 100, hp: 3650, dmg: 256, cost: 620, armor: 8 },
    ],
    mega: {
      name: 'MEGA·超载电磁帝', en: 'MegaTeslaApex', sprite: 'arc_overlord', lvl: 120,
      hp: 9400, dmg: 645, cost: 1650, armor: 13, cd: 0.96,
    },
  });

  addFamily({
    family: 'volt_orb', pool: 'lightning', atk: 'lightning', school: 'lightning',
    row: 'front', roleTag: '自爆核弹', skillId: 'death_nova', passiveId: 'chain_storm',
    skillName: '过载自爆',
    skillDesc: '超便宜核弹前排！冲锋吃伤，阵亡引爆电磁超新星，升阶觉醒【高压雷暴】边冲边电！',
    range: 115, cd: 1.22, armor: 2, speed: 345, traits: ['explode', 'aoe'],
    stages: [
      { name: '雷核爆球', en: 'VoltOrb',    sprite: 'volt_orb', lvl: 1,   hp: 340,  dmg: 19,  cost: 16,  catchCost: 16 },
      { name: '裂变电球', en: 'FissionOrb', sprite: 'volt_orb', lvl: 35,  hp: 1320, dmg: 68,  cost: 140 },
      { name: '聚变雷神球',en: 'FusionOrb', sprite: 'volt_orb', lvl: 100, hp: 4100, dmg: 205, cost: 540, armor: 7 },
    ],
    mega: {
      name: 'MEGA·反物质雷核', en: 'MegaVoltOrb', sprite: 'volt_orb', lvl: 120,
      hp: 10400, dmg: 520, cost: 1500, armor: 11, cd: 0.95,
    },
  });

  addFamily({
    family: 'spark_lynx', pool: 'lightning', atk: 'lightning', school: 'lightning',
    row: 'mid', roleTag: '闪现刺客', skillId: 'blink_strike', passiveId: 'blade_frenzy',
    skillName: '雷闪突袭',
    skillDesc: '满能化雷瞬移直切敌方后排！升阶觉醒【猎杀狂潮】，击杀敌军立刻刷新攻速暴击连斩！',
    range: 135, cd: 0.9, armor: 1, speed: 355, traits: ['blink', 'crit'],
    stages: [
      { name: '迅雷影豹', en: 'SparkLynx', sprite: 'spark_lynx', lvl: 1,   hp: 230,  dmg: 26,  cost: 20,  catchCost: 20 },
      { name: '雷刃猎豹', en: 'VoltPard',  sprite: 'spark_lynx', lvl: 35,  hp: 960,  dmg: 96,  cost: 155 },
      { name: '疾风雷狼王',en: 'StormLynx',sprite: 'volt_wolf',  lvl: 100, hp: 3100, dmg: 285, cost: 600, cd: 0.8 },
    ],
    mega: {
      name: 'MEGA·天雷疾影神', en: 'MegaVoltWolf', sprite: 'volt_wolf', lvl: 120,
      hp: 7900, dmg: 710, cost: 1600, armor: 8, cd: 0.65,
    },
  });

  addFamily({
    family: 'storm_totem', pool: 'lightning', atk: 'lightning', school: 'lightning',
    row: 'back', roleTag: '攻速光环', skillId: 'aura_haste', passiveId: 'chain_storm',
    skillName: '雷霆战吼',
    skillDesc: '中后排攻速图腾！为友军提供+30%攻速光环，升阶觉醒【高压雷暴】持续召唤天雷光柱！',
    range: 460, cd: 1.35, armor: 2, speed: 245, traits: ['aura_atk'],
    stages: [
      { name: '雷鸣图腾', en: 'StormTotem',  sprite: 'storm_totem', lvl: 1,   hp: 250,  dmg: 21,  cost: 24,  catchCost: 24 },
      { name: '唤雷祭司', en: 'BoltShaman',  sprite: 'storm_totem', lvl: 35,  hp: 1040, dmg: 78,  cost: 160 },
      { name: '天罚先知', en: 'TempestSeer', sprite: 'storm_totem', lvl: 100, hp: 3300, dmg: 235, cost: 600, armor: 6 },
    ],
    mega: {
      name: 'MEGA·万雷司命柱', en: 'MegaStormTotem', sprite: 'storm_totem', lvl: 120,
      hp: 8400, dmg: 590, cost: 1580, armor: 10, cd: 1.0,
    },
  });

  addFamily({
    family: 'thunder_drake', pool: 'lightning', weight: 10, semiLegendary: true,
    atk: 'lightning', def: 'dragon', school: 'lightning',
    row: 'mid', roleTag: '稀有雷龙', skillId: 'tesla_spray', passiveId: 'chain_storm',
    skillName: '龙雷狂潮',
    skillDesc: '稀有龙甲雷兽（35%捕率）！天生觉醒【高压雷暴】+真龙护甲，每次攻击放出巨型连锁雷电！',
    range: 360, cd: 1.12, armor: 5, speed: 300, traits: ['aoe', 'crit'],
    stages: [
      { name: '暴风雷龙',   en: 'ThunderDrake', sprite: 'thunder_drake', lvl: 35,  hp: 1580, dmg: 118, cost: 110, catchCost: 110 },
      { name: '太古雷翼龙', en: 'VoltWyvern',   sprite: 'thunder_drake', lvl: 100, hp: 4600, dmg: 320, cost: 590, armor: 9 },
    ],
    mega: {
      name: 'MEGA·苍雷翼龙皇', en: 'MegaThunderDrake', sprite: 'thunder_drake', lvl: 120,
      hp: 11600, dmg: 800, cost: 1750, armor: 14, cd: 0.88,
    },
  });

  addFamily({
    family: 'storm_roc', legendary: true, atk: 'lightning', school: 'lightning',
    row: 'mid', roleTag: '神兽天罚', skillId: 'sky_thunder', passiveId: 'chain_storm',
    skillName: '九天雷劫',
    skillDesc: '【太古神兽】普攻3连跳连锁闪电+【高压雷暴】被动，大招连降4道天雷光柱全屏轰穿！',
    range: 460, cd: 1.02, armor: 7, speed: 325, traits: ['aoe', 'stun'],
    stages: [
      { name: '天穹雷鹏', en: 'StormRoc',    sprite: 'storm_roc', lvl: 50,  hp: 3250, dmg: 225, cost: 480,  catchCost: 480 },
      { name: '苍穹雷皇', en: 'ThunderKing', sprite: 'storm_roc', lvl: 100, hp: 8400, dmg: 545, cost: 1120, armor: 12 },
    ],
    mega: {
      name: 'MEGA·灭世雷神鹏', en: 'MegaStormRoc', sprite: 'storm_roc', lvl: 120,
      hp: 20500, dmg: 1340, cost: 2400, armor: 18, cd: 0.8,
    },
  });

  // =========================================================================
  // 3. ❄️💧 霜水系 (WATER / ICE) — 4 Wild + 1 Semi-Mythic + 1 Mythic (冰凰!)
  // =========================================================================
  addFamily({
    family: 'frost_golem', pool: 'water', atk: 'water', school: 'ice',
    row: 'front', roleTag: '反制冰冻', skillId: 'counter_freeze', passiveId: 'frost_aura',
    skillName: '寒冰反甲',
    skillDesc: '重甲顶前排！敌人打它即被冻成冰块，升阶觉醒【绝对零度域】持续寒霜伤敌且碎冰引爆！',
    range: 115, cd: 1.4, armor: 6, speed: 235, traits: ['freeze', 'slow', 'shield'],
    stages: [
      { name: '寒霜晶卫', en: 'FrostGolem',   sprite: 'frost_golem',  lvl: 1,   hp: 380,  dmg: 20,  cost: 24,  catchCost: 24 },
      { name: '永冻堡垒', en: 'GlacierGuard', sprite: 'tide_turtle',  lvl: 35,  hp: 1580, dmg: 72,  cost: 165, armor: 10 },
      { name: '极寒晶神', en: 'CryoCitadel',  sprite: 'tidal_warden', lvl: 100, hp: 4900, dmg: 210, cost: 630, armor: 15 },
    ],
    mega: {
      name: 'MEGA·永冬泰坦堡', en: 'MegaFrostGolem', sprite: 'tidal_warden', lvl: 120,
      hp: 12400, dmg: 525, cost: 1650, armor: 21, cd: 1.1,
    },
  });

  addFamily({
    family: 'glacier_drake', pool: 'water', atk: 'water', school: 'ice',
    row: 'mid', roleTag: '冰刺群控', skillId: 'frost_spikes', passiveId: 'frost_aura',
    skillName: '极地冰刺',
    skillDesc: '远程发射冰晶长矛召唤破土冰刺阵！升阶觉醒【绝对零度域】，碎冰爆裂席卷敌群！',
    range: 390, cd: 1.28, armor: 3, speed: 265, traits: ['aoe', 'slow', 'freeze'],
    stages: [
      { name: '冰刺幼兽',   en: 'GlacierCub', sprite: 'glacier_drake', lvl: 1,   hp: 280,  dmg: 23,  cost: 22,  catchCost: 22 },
      { name: '凛冬霜兽',   en: 'RimeBeast',  sprite: 'glacier_drake', lvl: 35,  hp: 1120, dmg: 85,  cost: 155 },
      { name: '极寒冰兽王', en: 'FrostKing',  sprite: 'glacier_drake', lvl: 100, hp: 3550, dmg: 255, cost: 590, armor: 7 },
    ],
    mega: {
      name: 'MEGA·极地冰龙帝', en: 'MegaFrostKing', sprite: 'glacier_drake', lvl: 120,
      hp: 9100, dmg: 640, cost: 1600, armor: 12, cd: 0.98,
    },
  });

  addFamily({
    family: 'tide_crab', pool: 'water', atk: 'water', school: 'water',
    row: 'front', roleTag: '击退前排', skillId: 'tidal_push', passiveId: 'sanctuary_pulse',
    skillName: '怒涛击退',
    skillDesc: '硬汉前排！巨螯掀起怒涛击退敌军，升阶觉醒【圣泉潮涌】周期群奶并震退前排敌军！',
    range: 125, cd: 1.26, armor: 5, speed: 260, traits: ['push', 'aoe'],
    stages: [
      { name: '沧澜钳魔', en: 'TideCrab',    sprite: 'tide_crab',    lvl: 1,   hp: 360,  dmg: 22,  cost: 18,  catchCost: 18 },
      { name: '深海霸蟹', en: 'AbyssCrab',   sprite: 'tide_crab',    lvl: 35,  hp: 1420, dmg: 80,  cost: 150, armor: 8 },
      { name: '潮汐巨螯', en: 'TidalWarden', sprite: 'tidal_warden', lvl: 100, hp: 4450, dmg: 235, cost: 580, armor: 12 },
    ],
    mega: {
      name: 'MEGA·海渊霸皇蟹', en: 'MegaTideCrab', sprite: 'tide_crab', lvl: 120,
      hp: 11200, dmg: 590, cost: 1580, armor: 17, cd: 0.98,
    },
  });

  addFamily({
    family: 'abyss_siren', pool: 'water', atk: 'water', school: 'water',
    row: 'back', roleTag: '穿透水炮', skillId: 'hydro_beam', passiveId: 'sanctuary_pulse',
    skillName: '极光水炮',
    skillDesc: '超远射程后排！高压水炮贯穿整条直线，升阶觉醒【圣泉潮涌】同时护航全队血线！',
    range: 520, cd: 1.32, armor: 1, speed: 270, traits: ['pierce', 'aoe'],
    stages: [
      { name: '潮歌海妖', en: 'AbyssSiren',  sprite: 'abyss_siren', lvl: 1,   hp: 225,  dmg: 25,  cost: 20,  catchCost: 20 },
      { name: '沧渊水灵', en: 'TideOracle',  sprite: 'abyss_siren', lvl: 35,  hp: 950,  dmg: 92,  cost: 155 },
      { name: '极光海后', en: 'AuroraQueen', sprite: 'abyss_siren', lvl: 100, hp: 3050, dmg: 272, cost: 590 },
    ],
    mega: {
      name: 'MEGA·深海极光神后', en: 'MegaAbyssSiren', sprite: 'abyss_siren', lvl: 120,
      hp: 7800, dmg: 680, cost: 1580, armor: 7, cd: 1.0,
    },
  });

  addFamily({
    family: 'glacial_wolf', pool: 'water', weight: 10, semiLegendary: true,
    atk: 'water', def: 'water', school: 'ice',
    row: 'mid', roleTag: '稀有霜狼', skillId: 'frost_spikes', passiveId: 'frost_aura',
    skillName: '冰霜风暴',
    skillDesc: '稀有霜系精英（35%捕率）！天生觉醒【绝对零度域】，高攻速连发冰矛并持续冰封敌群！',
    range: 380, cd: 1.06, armor: 4, speed: 320, traits: ['freeze', 'slow', 'crit'],
    stages: [
      { name: '凛冬霜狼', en: 'GlacialWolf', sprite: 'glacial_wolf',      lvl: 35,  hp: 1500, dmg: 112, cost: 105, catchCost: 105 },
      { name: '渊海魔蛟', en: 'Leviathan',   sprite: 'leviathan_serpent', lvl: 100, hp: 4550, dmg: 312, cost: 580, armor: 9 },
    ],
    mega: {
      name: 'MEGA·极渊灭世蛟', en: 'MegaLeviathan', sprite: 'leviathan_serpent', lvl: 120,
      hp: 11500, dmg: 780, cost: 1750, armor: 14, cd: 0.85,
    },
  });

  addFamily({
    family: 'frost_phoenix', legendary: true, atk: 'water', school: 'ice',
    row: 'front', roleTag: '神兽反冻', skillId: 'phoenix_freeze', passiveId: 'frost_aura',
    skillName: '霜翼反冻·绝对零度',
    skillDesc: '【太古神兽】敌人只要敢打冰凰立刻被冻成冰雕！天生觉醒【绝对零度域】+大招全屏暴风雪！',
    range: 350, cd: 1.12, armor: 8, speed: 305, traits: ['freeze', 'slow', 'aoe'],
    stages: [
      { name: '霜翼冰凰',   en: 'FrostPhoenix',  sprite: 'frost_phoenix', lvl: 50,  hp: 3600, dmg: 210, cost: 520,  catchCost: 520 },
      { name: '永冬冰凰王', en: 'CryoSovereign', sprite: 'frost_phoenix', lvl: 100, hp: 9200, dmg: 510, cost: 1180, armor: 14 },
    ],
    mega: {
      name: 'MEGA·绝对零度冰皇', en: 'MegaFrostPhoenix', sprite: 'frost_phoenix', lvl: 120,
      hp: 22800, dmg: 1280, cost: 2500, armor: 21, cd: 0.86,
    },
  });

  // =========================================================================
  // 4. 🌿☠ 翠毒系 (GRASS / POISON) — 4 Wild + 1 Semi-Mythic + 1 Mythic
  // =========================================================================
  addFamily({
    family: 'thorn_ent', pool: 'grass', atk: 'grass', school: 'grass',
    row: 'front', roleTag: '反伤重生', skillId: 'thorn_regen', passiveId: 'sanctuary_pulse',
    skillName: '荆棘再生',
    skillDesc: '不死肉盾！自带持续回血、25%荆棘反伤与复活，升阶觉醒【圣泉潮涌】为周围友军持续回血！',
    range: 120, cd: 1.45, armor: 6, speed: 230, traits: ['regen', 'thorns', 'revive'],
    stages: [
      { name: '荆棘树卫',   en: 'ThornEnt',      sprite: 'thorn_ent',      lvl: 1,   hp: 390,  dmg: 19,  cost: 24,  catchCost: 24 },
      { name: '铁木树魔',   en: 'Ironbark',      sprite: 'thorn_ent',      lvl: 35,  hp: 1560, dmg: 70,  cost: 160, armor: 9 },
      { name: '古森巨树人', en: 'AncientTreant', sprite: 'ancient_treant', lvl: 100, hp: 4850, dmg: 205, cost: 620, armor: 14 },
    ],
    mega: {
      name: 'MEGA·世界树古神', en: 'MegaAncientTreant', sprite: 'ancient_treant', lvl: 120,
      hp: 12500, dmg: 510, cost: 1650, armor: 20, cd: 1.12,
    },
  });

  addFamily({
    family: 'venom_hydra', pool: 'grass', atk: 'grass', school: 'poison',
    row: 'mid', roleTag: '剧毒连锁', skillId: 'venom_cloud', passiveId: 'plague_spread',
    skillName: '剧毒新星',
    skillDesc: '中排腐蚀毒蛇！升阶觉醒【瘟疫连锁】被动，中毒小怪阵亡瞬间连环毒爆传染全屏！',
    range: 365, cd: 1.3, armor: 2, speed: 270, traits: ['aoe', 'pierce'],
    stages: [
      { name: '毒牙幼蛇',   en: 'VenomSerpent', sprite: 'venom_hydra', lvl: 1,   hp: 275,  dmg: 23,  cost: 20,  catchCost: 20 },
      { name: '腐液毒蟒',   en: 'BlightViper',  sprite: 'venom_hydra', lvl: 35,  hp: 1120, dmg: 86,  cost: 155 },
      { name: '蚀渊九头蛇', en: 'VenomHydra',   sprite: 'venom_hydra', lvl: 100, hp: 3550, dmg: 256, cost: 590, armor: 6 },
    ],
    mega: {
      name: 'MEGA·灭世毒龙王', en: 'MegaVenomHydra', sprite: 'venom_hydra', lvl: 120,
      hp: 9100, dmg: 645, cost: 1600, armor: 11, cd: 0.98,
    },
  });

  addFamily({
    family: 'blade_mantis', pool: 'grass', atk: 'grass', school: 'grass',
    row: 'front', roleTag: '吸血暴击', skillId: 'leaf_vamp', passiveId: 'blade_frenzy',
    skillName: '嗜血飞叶',
    skillDesc: '高速近战收割机！35%伤害吸血+暴击，升阶觉醒【猎杀狂潮】击杀重置冷却一路狂砍！',
    range: 130, cd: 0.86, armor: 2, speed: 340, traits: ['crit', 'regen'],
    stages: [
      { name: '翠刃螳螂', en: 'BladeMantis',   sprite: 'blade_mantis',   lvl: 1,   hp: 260,  dmg: 25,  cost: 20,  catchCost: 20 },
      { name: '毒刃魔蝎', en: 'VenomScorpion', sprite: 'venom_scorpion', lvl: 35,  hp: 1080, dmg: 92,  cost: 155 },
      { name: '影叶刀圣', en: 'JadeReaper',    sprite: 'blade_mantis',   lvl: 100, hp: 3400, dmg: 278, cost: 600, cd: 0.76 },
    ],
    mega: {
      name: 'MEGA·翠影无双斩', en: 'MegaBladeMantis', sprite: 'blade_mantis', lvl: 120,
      hp: 8600, dmg: 695, cost: 1600, armor: 9, cd: 0.62,
    },
  });

  addFamily({
    family: 'bloom_spirit', pool: 'grass', atk: 'grass', school: 'grass',
    row: 'back', roleTag: '群体治疗', skillId: 'ally_heal', passiveId: 'sanctuary_pulse',
    skillName: '生命甘露',
    skillDesc: '核心奶妈放后排！翡翠光链强保前排，升阶觉醒【圣泉潮涌】全队持续群体续航！',
    range: 495, cd: 1.38, armor: 1, speed: 255, traits: ['heal', 'regen'],
    stages: [
      { name: '灵花祭司', en: 'BloomSpirit', sprite: 'bloom_spirit', lvl: 1,   hp: 245,  dmg: 18,  cost: 22,  catchCost: 22 },
      { name: '圣林花仙', en: 'GroveDryad',  sprite: 'bloom_spirit', lvl: 35,  hp: 980,  dmg: 66,  cost: 155 },
      { name: '生命之母', en: 'LifeOracle',  sprite: 'bloom_spirit', lvl: 100, hp: 3150, dmg: 192, cost: 580 },
    ],
    mega: {
      name: 'MEGA·创世花灵神', en: 'MegaBloomSpirit', sprite: 'bloom_spirit', lvl: 120,
      hp: 8200, dmg: 490, cost: 1550, armor: 8, cd: 1.05,
    },
  });

  addFamily({
    family: 'emerald_wyrm', pool: 'grass', weight: 10, semiLegendary: true,
    atk: 'grass', def: 'dragon', school: 'grass',
    row: 'mid', roleTag: '稀有森龙', skillId: 'leaf_vamp', passiveId: 'plague_spread',
    skillName: '苍翠风暴',
    skillDesc: '稀有翠绿天龙（35%捕率）！真龙护甲+飞叶吸血+【瘟疫连锁】清场续航全能！',
    range: 360, cd: 1.1, armor: 5, speed: 315, traits: ['aoe', 'regen', 'crit'],
    stages: [
      { name: '翡翠天龙', en: 'EmeraldWyrm', sprite: 'emerald_wyrm', lvl: 35,  hp: 1580, dmg: 112, cost: 110, catchCost: 110 },
      { name: '苍穹翠龙', en: 'JadeDragon',  sprite: 'emerald_wyrm', lvl: 100, hp: 4650, dmg: 310, cost: 590, armor: 9 },
    ],
    mega: {
      name: 'MEGA·裂空苍翠皇', en: 'MegaEmeraldWyrm', sprite: 'emerald_wyrm', lvl: 120,
      hp: 11800, dmg: 785, cost: 1750, armor: 14, cd: 0.85,
    },
  });

  addFamily({
    family: 'verdant_lord', legendary: true, atk: 'grass', school: 'grass',
    row: 'mid', roleTag: '神兽复苏', skillId: 'forest_sanctuary', passiveId: 'sanctuary_pulse',
    skillName: '森罗复苏',
    skillDesc: '【太古神兽】全屏飞叶风暴+【圣泉潮涌】全队治疗与复活护佑，越打越满血！',
    range: 440, cd: 1.15, armor: 7, speed: 300, traits: ['heal', 'aoe', 'revive'],
    stages: [
      { name: '森罗圣鹿', en: 'VerdantLord', sprite: 'verdant_lord', lvl: 50,  hp: 3550, dmg: 205, cost: 490,  catchCost: 490 },
      { name: '万木之王', en: 'ForestKing',  sprite: 'verdant_lord', lvl: 100, hp: 9100, dmg: 495, cost: 1140, armor: 12 },
    ],
    mega: {
      name: 'MEGA·创世森罗神', en: 'MegaVerdantLord', sprite: 'verdant_lord', lvl: 120,
      hp: 22400, dmg: 1240, cost: 2450, armor: 19, cd: 0.88,
    },
  });

  // =========================================================================
  // 5. 👁 虚空超能系 (PSYCHIC / VOID) — 4 Wild + 1 Semi-Mythic + 1 Mythic
  // =========================================================================
  addFamily({
    family: 'void_wraith', pool: 'psychic', atk: 'psychic', school: 'psychic',
    row: 'front', roleTag: '闪避幽灵', skillId: 'phase_evade', passiveId: 'gravity_crush',
    skillName: '虚空相位',
    skillDesc: '闪避副坦！30%闪避+暗影吸血，升阶觉醒【虚空坍缩】聚怪破甲直接湮灭残血！',
    range: 135, cd: 1.12, armor: 3, speed: 305, traits: ['evade', 'regen'],
    stages: [
      { name: '幽冥影鬼', en: 'VoidWraith',  sprite: 'void_wraith', lvl: 1,   hp: 310,  dmg: 23,  cost: 20,  catchCost: 20 },
      { name: '暗影魔灵', en: 'ShadeFiend',  sprite: 'void_wraith', lvl: 35,  hp: 1240, dmg: 85,  cost: 155 },
      { name: '深渊冥王', en: 'AbyssWraith', sprite: 'void_wraith', lvl: 100, hp: 3850, dmg: 256, cost: 600, armor: 7 },
    ],
    mega: {
      name: 'MEGA·冥渊虚空神', en: 'MegaVoidWraith', sprite: 'void_wraith', lvl: 120,
      hp: 9700, dmg: 645, cost: 1600, armor: 12, cd: 0.88,
    },
  });

  addFamily({
    family: 'astral_mage', pool: 'psychic', atk: 'psychic', school: 'psychic',
    row: 'back', roleTag: '引力聚爆', skillId: 'void_vortex', passiveId: 'gravity_crush',
    skillName: '引力星爆',
    skillDesc: '后排团控法师！漩涡吸聚敌群引爆星爆，升阶觉醒【虚空坍缩】周期湮灭低血杂兵！',
    range: 505, cd: 1.34, armor: 1, speed: 265, traits: ['aoe'],
    stages: [
      { name: '星界学徒',   en: 'AstralMage',  sprite: 'astral_mage', lvl: 1,   hp: 225,  dmg: 26,  cost: 22,  catchCost: 22 },
      { name: '秘法术士',   en: 'VoidWarlock', sprite: 'astral_mage', lvl: 35,  hp: 960,  dmg: 96,  cost: 160 },
      { name: '虚空大魔导', en: 'ArchVoid',    sprite: 'astral_mage', lvl: 100, hp: 3100, dmg: 282, cost: 610 },
    ],
    mega: {
      name: 'MEGA·星穹大贤者', en: 'MegaAstralMage', sprite: 'astral_mage', lvl: 120,
      hp: 7900, dmg: 710, cost: 1620, armor: 8, cd: 1.0,
    },
  });

  addFamily({
    family: 'mind_eye', pool: 'psychic', atk: 'psychic', school: 'psychic',
    row: 'mid', roleTag: '破甲光环', skillId: 'aura_shred', passiveId: 'gravity_crush',
    skillName: '衰弱诅咒',
    skillDesc: '放中排压制敌军！暗紫光环降低大范围护甲，升阶觉醒【虚空坍缩】让全队输出暴涨！',
    range: 425, cd: 1.28, armor: 2, speed: 260, traits: ['aura_def', 'pierce'],
    stages: [
      { name: '魔瞳魔偶', en: 'MindEye', sprite: 'permafrost_fortress', lvl: 1,   hp: 265,  dmg: 21,  cost: 22,  catchCost: 22 },
      { name: '裂魂之眼', en: 'SoulEye', sprite: 'permafrost_fortress', lvl: 35,  hp: 1080, dmg: 80,  cost: 155 },
      { name: '全知魔瞳', en: 'OmniEye', sprite: 'permafrost_fortress', lvl: 100, hp: 3450, dmg: 242, cost: 590, armor: 6 },
    ],
    mega: {
      name: 'MEGA·全视虚空眼', en: 'MegaMindEye', sprite: 'permafrost_fortress', lvl: 120,
      hp: 8800, dmg: 610, cost: 1580, armor: 11, cd: 0.96,
    },
  });

  addFamily({
    family: 'shadow_blade', pool: 'psychic', atk: 'psychic', school: 'psychic',
    row: 'mid', roleTag: '残血斩杀', skillId: 'execute_slash', passiveId: 'blade_frenzy',
    skillName: '影杀处决',
    skillDesc: '冷血收割刺客！锁定残血瞬移2.5倍处决，升阶觉醒【猎杀狂潮】斩杀即刷新连杀！',
    range: 140, cd: 0.92, armor: 2, speed: 350, traits: ['blink', 'crit'],
    stages: [
      { name: '影刃刺客', en: 'ShadowBlade',  sprite: 'shadow_blade', lvl: 1,   hp: 240,  dmg: 27,  cost: 22,  catchCost: 22 },
      { name: '暗夜斩灵', en: 'DreadLich',    sprite: 'shadow_blade', lvl: 35,  hp: 990,  dmg: 98,  cost: 160 },
      { name: '虚空影圣', en: 'VoidAssassin', sprite: 'shadow_blade', lvl: 100, hp: 3200, dmg: 292, cost: 610, cd: 0.8 },
    ],
    mega: {
      name: 'MEGA·终末影杀神', en: 'MegaShadowBlade', sprite: 'shadow_blade', lvl: 120,
      hp: 8200, dmg: 735, cost: 1620, armor: 9, cd: 0.65,
    },
  });

  addFamily({
    family: 'astral_dragon', pool: 'psychic', weight: 10, semiLegendary: true,
    atk: 'psychic', def: 'dragon', school: 'psychic',
    row: 'mid', roleTag: '稀有星龙', skillId: 'void_vortex', passiveId: 'gravity_crush',
    skillName: '星灵漩涡',
    skillDesc: '稀有星穹龙族（35%捕率）！天生觉醒【虚空坍缩】+高闪避吸血，漩涡聚怪清屏！',
    range: 365, cd: 1.12, armor: 5, speed: 320, traits: ['evade', 'aoe', 'regen'],
    stages: [
      { name: '星银圣龙',   en: 'AstralDragon', sprite: 'astral_dragon', lvl: 35,  hp: 1560, dmg: 118, cost: 115, catchCost: 115 },
      { name: '深渊星魔龙', en: 'VoidDragon',   sprite: 'astral_dragon', lvl: 100, hp: 4650, dmg: 325, cost: 600, armor: 9 },
    ],
    mega: {
      name: 'MEGA·银翼星穹皇', en: 'MegaAstralDragon', sprite: 'astral_dragon', lvl: 120,
      hp: 11800, dmg: 820, cost: 1780, armor: 14, cd: 0.86,
    },
  });

  addFamily({
    family: 'void_sovereign', legendary: true, atk: 'psychic', school: 'psychic',
    row: 'back', roleTag: '神兽星裂', skillId: 'astral_rift', passiveId: 'gravity_crush',
    skillName: '虚空裂界',
    skillDesc: '【太古神兽】超远虚空光束+【虚空坍缩】被动，群体破甲并直接湮灭低血敌军！',
    range: 525, cd: 1.08, armor: 6, speed: 305, traits: ['aoe', 'aura_def', 'pierce'],
    stages: [
      { name: '虚空主宰', en: 'VoidSovereign', sprite: 'void_sovereign', lvl: 50,  hp: 3250, dmg: 248, cost: 520,  catchCost: 520 },
      { name: '裂界星神', en: 'RiftLord',      sprite: 'void_sovereign', lvl: 100, hp: 8250, dmg: 600, cost: 1180, armor: 11 },
    ],
    mega: {
      name: 'MEGA·太初裂界魔神', en: 'MegaVoidSovereign', sprite: 'void_sovereign', lvl: 120,
      hp: 20400, dmg: 1480, cost: 2500, armor: 18, cd: 0.84,
    },
  });

  // =========================================================================
  // 6. ✊ 岩钢格斗系 (FIGHTER / ROCK) — 4 Wild + 1 Semi-Mythic + 1 Mythic
  // =========================================================================
  addFamily({
    family: 'iron_titan', pool: 'fighter', atk: 'fighter', school: 'fighter',
    row: 'front', roleTag: '震地自爆', skillId: 'quake_slam', passiveId: 'quake_aftershock',
    skillName: '裂地重击',
    skillDesc: '前排控场重坦！升阶觉醒【震地金身】定时震晕敌群并刷护盾，满级附带临死震地自爆！',
    range: 120, cd: 1.48, armor: 6, speed: 225, traits: ['stun', 'aoe'],
    stages: [
      { name: '碎岩傀儡', en: 'RockGolem',     sprite: 'iron_titan',     lvl: 1,   hp: 390,  dmg: 22,  cost: 22,  catchCost: 22 },
      { name: '重甲巨岩', en: 'IronTitan',     sprite: 'iron_titan',     lvl: 35,  hp: 1550, dmg: 78,  cost: 160, armor: 10 },
      { name: '裂地泰坦', en: 'QuakeColossus', sprite: 'quake_colossus', lvl: 100, hp: 4800, dmg: 235, cost: 620, armor: 14, traits: ['stun', 'aoe', 'explode'] },
    ],
    mega: {
      name: 'MEGA·灭地岩皇神', en: 'MegaQuakeColossus', sprite: 'quake_colossus', lvl: 120,
      hp: 12200, dmg: 590, cost: 1650, armor: 20, cd: 1.12, traits: ['stun', 'aoe', 'explode', 'shield'],
    },
  });

  addFamily({
    family: 'steel_behemoth', pool: 'fighter', atk: 'fighter', school: 'fighter',
    row: 'front', roleTag: '绝对铁壁', skillId: 'iron_wall', passiveId: 'quake_aftershock',
    skillName: '黄金铁壁',
    skillDesc: '最高护甲主坦！开启黄金护盾吸收海量伤害，升阶觉醒【震地金身】越扛越硬！',
    range: 115, cd: 1.45, armor: 9, speed: 235, traits: ['shield'],
    stages: [
      { name: '玄铁甲虫',   en: 'SteelBeetle',   sprite: 'steel_behemoth', lvl: 1,   hp: 410,  dmg: 18,  cost: 24,  catchCost: 24 },
      { name: '钢甲战兽',   en: 'IronRhino',     sprite: 'steel_behemoth', lvl: 35,  hp: 1650, dmg: 68,  cost: 165, armor: 13 },
      { name: '钢铁巨神兵', en: 'SteelColossus', sprite: 'steel_behemoth', lvl: 100, hp: 5200, dmg: 198, cost: 630, armor: 18 },
    ],
    mega: {
      name: 'MEGA·永恒金刚神', en: 'MegaSteelBehemoth', sprite: 'steel_behemoth', lvl: 120,
      hp: 13200, dmg: 495, cost: 1680, armor: 25, cd: 1.15,
    },
  });

  addFamily({
    family: 'fist_monk', pool: 'fighter', atk: 'fighter', school: 'fighter',
    row: 'front', roleTag: '崩山连拳', skillId: 'breaker_combo', passiveId: 'blade_frenzy',
    skillName: '崩山连拳',
    skillDesc: '近战狂暴武神！高攻速高暴击，升阶觉醒【猎杀狂潮】击杀立刻连拳收割！',
    range: 125, cd: 0.94, armor: 3, speed: 305, traits: ['crit', 'stun'],
    stages: [
      { name: '斗气武徒', en: 'FistMonk',     sprite: 'fist_monk', lvl: 1,   hp: 300,  dmg: 26,  cost: 20,  catchCost: 20 },
      { name: '破军拳魔', en: 'BrawlerDemon', sprite: 'fist_monk', lvl: 35,  hp: 1220, dmg: 94,  cost: 155 },
      { name: '崩山战神', en: 'WarAsura',     sprite: 'fist_monk', lvl: 100, hp: 3800, dmg: 282, cost: 600, cd: 0.82 },
    ],
    mega: {
      name: 'MEGA·斗战胜拳帝', en: 'MegaFistMonk', sprite: 'fist_monk', lvl: 120,
      hp: 9500, dmg: 705, cost: 1600, armor: 11, cd: 0.66,
    },
  });

  addFamily({
    family: 'sand_wyrm', pool: 'fighter', atk: 'fighter', school: 'fighter',
    row: 'mid', roleTag: '穿甲破坦', skillId: 'armor_pierce', passiveId: 'blade_frenzy',
    skillName: '地刺穿甲',
    skillDesc: '中排破甲猎手！无视60%护甲专撕重甲前排，升阶觉醒【猎杀狂潮】越杀越狂暴！',
    range: 295, cd: 1.18, armor: 3, speed: 300, traits: ['pierce', 'crit'],
    stages: [
      { name: '沙脊猎手', en: 'SandStalker', sprite: 'sand_wyrm', lvl: 1,   hp: 270,  dmg: 25,  cost: 20,  catchCost: 20 },
      { name: '裂沙龙兽', en: 'DuneDrake',   sprite: 'sand_wyrm', lvl: 35,  hp: 1100, dmg: 92,  cost: 155 },
      { name: '荒漠地龙', en: 'SandWyrm',    sprite: 'sand_wyrm', lvl: 100, hp: 3450, dmg: 276, cost: 590, def: 'dragon' },
    ],
    mega: {
      name: 'MEGA·烈沙弑龙皇', en: 'MegaSandWyrm', sprite: 'sand_wyrm', lvl: 120,
      hp: 8800, dmg: 695, cost: 1600, armor: 11, cd: 0.9, def: 'dragon',
    },
  });

  addFamily({
    family: 'steel_serpent', pool: 'fighter', weight: 10, semiLegendary: true,
    atk: 'fighter', def: 'fighter', school: 'fighter',
    row: 'front', roleTag: '稀有钢蟒', skillId: 'iron_wall', passiveId: 'quake_aftershock',
    skillName: '玄钢护壁',
    skillDesc: '稀有锻钢巨蟒（35%捕率）！天生觉醒【震地金身】，巨额护盾+范围震晕一夫当关！',
    range: 135, cd: 1.24, armor: 10, speed: 265, traits: ['shield', 'stun', 'aoe'],
    stages: [
      { name: '玄钢巨蟒', en: 'SteelSerpent', sprite: 'steel_serpent', lvl: 35,  hp: 1950, dmg: 102, cost: 115, catchCost: 115 },
      { name: '陨铁霸蟒', en: 'IronWyrm',     sprite: 'steel_serpent', lvl: 100, hp: 5600, dmg: 280, cost: 600, armor: 16 },
    ],
    mega: {
      name: 'MEGA·星铁灭世蟒', en: 'MegaSteelSerpent', sprite: 'steel_serpent', lvl: 120,
      hp: 14200, dmg: 700, cost: 1780, armor: 23, cd: 0.98,
    },
  });

  addFamily({
    family: 'obsidian_god', legendary: true, atk: 'fighter', school: 'fighter',
    row: 'front', roleTag: '神兽震地', skillId: 'titan_cataclysm', passiveId: 'quake_aftershock',
    skillName: '天崩地裂',
    skillDesc: '【太古神兽】终极泰坦主坦！天生觉醒【震地金身】+大招天崩地裂群体眩晕1.5秒！',
    range: 155, cd: 1.28, armor: 13, speed: 255, traits: ['stun', 'aoe', 'shield'],
    stages: [
      { name: '黑曜巨神',   en: 'ObsidianGod', sprite: 'obsidian_god', lvl: 50,  hp: 4350, dmg: 210, cost: 500,  catchCost: 500 },
      { name: '苍岩泰坦王', en: 'TitanKing',   sprite: 'obsidian_god', lvl: 100, hp: 10900,dmg: 505, cost: 1150, armor: 20 },
    ],
    mega: {
      name: 'MEGA·创世黑曜皇', en: 'MegaObsidianGod', sprite: 'obsidian_god', lvl: 120,
      hp: 26500, dmg: 1260, cost: 2450, armor: 28, cd: 1.0,
    },
  });

  // =========================================================================
  // 7. 🐾 荒兽普通系 (NORMAL) — 4 Wild + 1 Semi-Mythic + 1 Mythic
  // =========================================================================
  addFamily({
    family: 'sky_hawk', pool: 'normal', atk: 'normal', school: 'normal',
    row: 'back', roleTag: '极速连射', skillId: 'sonic_barrage', passiveId: 'blade_frenzy',
    skillName: '音速连矢',
    skillDesc: '超便宜后排机关枪！全游戏最快攻速，升阶觉醒【猎杀狂潮】击杀触发疯狂箭雨连射！',
    range: 525, cd: 0.84, armor: 1, speed: 345, traits: ['crit'],
    stages: [
      { name: '苍穹猎鹰', en: 'SkyHawk',     sprite: 'sky_hawk', lvl: 1,   hp: 220,  dmg: 20,  cost: 16,  catchCost: 16 },
      { name: '疾风战隼', en: 'SteelFalcon', sprite: 'sky_hawk', lvl: 35,  hp: 920,  dmg: 76,  cost: 145 },
      { name: '裂空神雕', en: 'StormEagle',  sprite: 'sky_hawk', lvl: 100, hp: 2950, dmg: 225, cost: 560, cd: 0.72 },
    ],
    mega: {
      name: 'MEGA·飓风神翼雕', en: 'MegaSkyHawk', sprite: 'sky_hawk', lvl: 120,
      hp: 7500, dmg: 565, cost: 1520, armor: 7, cd: 0.58,
    },
  });

  addFamily({
    family: 'war_bear', pool: 'normal', atk: 'normal', school: 'normal',
    row: 'front', roleTag: '狂暴血坦', skillId: 'berserk_roar', passiveId: 'blade_frenzy',
    skillName: '血怒咆哮',
    skillDesc: '越残越猛的狂战血坦！血量越低攻速吸血越高，升阶觉醒【猎杀狂潮】一巴掌拍碎小怪！',
    range: 120, cd: 1.24, armor: 4, speed: 260, traits: ['regen'],
    stages: [
      { name: '狂鬃巨熊', en: 'WarBear',  sprite: 'war_bear', lvl: 1,   hp: 380,  dmg: 22,  cost: 20,  catchCost: 20 },
      { name: '钢爪战熊', en: 'IronBear', sprite: 'war_bear', lvl: 35,  hp: 1520, dmg: 82,  cost: 155, armor: 7 },
      { name: '荒原兽王', en: 'DireUrsa', sprite: 'war_bear', lvl: 100, hp: 4700, dmg: 245, cost: 590, armor: 11 },
    ],
    mega: {
      name: 'MEGA·血怒狂战熊皇', en: 'MegaWarBear', sprite: 'war_bear', lvl: 120,
      hp: 11900, dmg: 615, cost: 1600, armor: 16, cd: 0.96,
    },
  });

  addFamily({
    family: 'fang_wolf', pool: 'normal', atk: 'normal', school: 'normal',
    row: 'mid', roleTag: '猎群光环', skillId: 'aura_haste', passiveId: 'blade_frenzy',
    skillName: '猎群嚎叫',
    skillDesc: '狼群领袖！为附近友军提供+30%攻速光环，升阶觉醒【猎杀狂潮】疯狂连杀收割！',
    range: 145, cd: 1.02, armor: 3, speed: 340, traits: ['aura_atk', 'crit'],
    stages: [
      { name: '银牙幼狼', en: 'FangWolf',  sprite: 'fang_wolf', lvl: 1,   hp: 290,  dmg: 24,  cost: 22,  catchCost: 22 },
      { name: '苍月战狼', en: 'MoonWolf',  sprite: 'fang_wolf', lvl: 35,  hp: 1160, dmg: 88,  cost: 155 },
      { name: '蚀月狼王', en: 'AlphaWolf', sprite: 'fang_wolf', lvl: 100, hp: 3650, dmg: 262, cost: 600 },
    ],
    mega: {
      name: 'MEGA·天狼星战神', en: 'MegaFangWolf', sprite: 'fang_wolf', lvl: 120,
      hp: 9200, dmg: 660, cost: 1600, armor: 10, cd: 0.8,
    },
  });

  addFamily({
    family: 'stone_wyvern', pool: 'normal', atk: 'normal', def: 'dragon', school: 'dragon',
    row: 'mid', roleTag: '裂风破甲', skillId: 'armor_pierce', passiveId: 'blade_frenzy',
    skillName: '裂风俯冲',
    skillDesc: '古龙血脉飞龙！龙甲抗火+撕裂护甲，升阶觉醒【猎杀狂潮】极速扑杀敌军！',
    range: 315, cd: 1.06, armor: 4, speed: 330, traits: ['pierce', 'crit'],
    stages: [
      { name: '古翼幼龙', en: 'StoneWyvern', sprite: 'stone_wyvern', lvl: 1,   hp: 295,  dmg: 25,  cost: 24,  catchCost: 24 },
      { name: '岩翼飞龙', en: 'FossilDrake', sprite: 'stone_wyvern', lvl: 35,  hp: 1180, dmg: 92,  cost: 160 },
      { name: '暴风龙骑', en: 'GaleWyvern',  sprite: 'stone_wyvern', lvl: 100, hp: 3700, dmg: 274, cost: 610, armor: 8 },
    ],
    mega: {
      name: 'MEGA·太古裂风翼龙', en: 'MegaStoneWyvern', sprite: 'stone_wyvern', lvl: 120,
      hp: 9400, dmg: 685, cost: 1620, armor: 13, cd: 0.84,
    },
  });

  addFamily({
    family: 'aurora_serpent', pool: 'normal', weight: 10, semiLegendary: true,
    atk: 'normal', def: 'normal', school: 'water',
    row: 'mid', roleTag: '稀有极光蛟', skillId: 'ally_heal', passiveId: 'sanctuary_pulse',
    skillName: '极光赐福',
    skillDesc: '稀有极光海蛟（35%捕率）！天生觉醒【圣泉潮涌】，减速敌军同时群体回血！',
    range: 385, cd: 1.14, armor: 5, speed: 325, traits: ['heal', 'slow', 'aura_atk'],
    stages: [
      { name: '极光灵蛟', en: 'AuroraSerpent', sprite: 'aurora_serpent', lvl: 35,  hp: 1580, dmg: 106, cost: 110, catchCost: 110 },
      { name: '渊海鲸皇', en: 'AbyssOrca',     sprite: 'abyss_orca',     lvl: 100, hp: 4700, dmg: 295, cost: 580, armor: 9 },
    ],
    mega: {
      name: 'MEGA·极光海神鲸', en: 'MegaAbyssOrca', sprite: 'abyss_orca', lvl: 120,
      hp: 12000, dmg: 745, cost: 1750, armor: 14, cd: 0.88,
    },
  });

  addFamily({
    family: 'chrono_dragon', legendary: true, atk: 'normal', def: 'dragon', school: 'dragon',
    row: 'mid', roleTag: '神兽龙威', skillId: 'dragon_inferno', passiveId: 'global_burn',
    skillName: '太古龙威',
    skillDesc: '【太古神兽】时空苍龙！真龙护甲+全队攻速光环+【焚世焦热】赤金龙焰横扫全场！',
    range: 425, cd: 1.02, armor: 9, speed: 320, traits: ['aoe', 'aura_atk', 'crit'],
    stages: [
      { name: '太古苍龙', en: 'ChronoDragon', sprite: 'chrono_dragon', lvl: 50,  hp: 3700, dmg: 235, cost: 540,  catchCost: 540 },
      { name: '圣穹星龙', en: 'AstralDragon', sprite: 'chrono_dragon', lvl: 100, hp: 9400, dmg: 565, cost: 1200, armor: 15 },
    ],
    mega: {
      name: 'MEGA·永恒时空龙神', en: 'MegaChronoDragon', sprite: 'chrono_dragon', lvl: 120,
      hp: 23500, dmg: 1420, cost: 2550, armor: 22, cd: 0.8,
    },
  });

  // =========================================================================
  // 8. 🔮 秘境魂匣限定 (RELIC ORB HUNT EXCLUSIVES — 3 Special Families!)
  // =========================================================================
  addFamily({
    family: 'corrosive_maw', relicOnly: true, atk: 'grass', school: 'poison',
    row: 'mid', roleTag: '魂匣限定·毒潭', skillId: 'venom_cloud', passiveId: 'plague_spread',
    skillName: '蚀骨酸潭',
    skillDesc: '【秘境魂匣限定】超大腐蚀酸雾融化护甲+【瘟疫连锁】全屏连环毒爆！',
    range: 365, cd: 1.18, armor: 4, speed: 270, traits: ['aoe', 'aura_def'],
    stages: [
      { name: '蚀骨魔花', en: 'CorrosiveMaw', sprite: 'corrosive_maw', lvl: 35,  hp: 1420, dmg: 105, cost: 110, catchCost: 110 },
      { name: '冥渊噬花', en: 'AbyssMaw',     sprite: 'corrosive_maw', lvl: 100, hp: 4250, dmg: 295, cost: 560, armor: 8 },
    ],
    mega: {
      name: 'MEGA·幽冥噬界花神', en: 'MegaCorrosiveMaw', sprite: 'corrosive_maw', lvl: 120,
      hp: 10800, dmg: 745, cost: 1680, armor: 13, cd: 0.92,
    },
  });

  addFamily({
    family: 'plasma_mine', relicOnly: true, atk: 'lightning', school: 'lightning',
    row: 'front', roleTag: '魂匣限定·核爆', skillId: 'death_nova', passiveId: 'chain_storm',
    skillName: '超新星核爆',
    skillDesc: '【秘境魂匣限定】终极前排自爆核弹！超高血量+【高压雷暴】+阵亡毁天灭地核爆！',
    range: 120, cd: 1.24, armor: 6, speed: 330, traits: ['explode', 'stun', 'aoe'],
    stages: [
      { name: '裂核晶偶',   en: 'PlasmaMine', sprite: 'plasma_mine', lvl: 35,  hp: 1850, dmg: 92,  cost: 120, catchCost: 120 },
      { name: '超新星核偶', en: 'NovaCore',   sprite: 'plasma_mine', lvl: 100, hp: 5200, dmg: 255, cost: 580, armor: 11 },
    ],
    mega: {
      name: 'MEGA·奇点毁灭核神', en: 'MegaPlasmaMine', sprite: 'plasma_mine', lvl: 120,
      hp: 13400, dmg: 645, cost: 1700, armor: 16, cd: 0.96,
    },
  });

  addFamily({
    family: 'eclipse_overlord', relicOnly: true, atk: 'psychic', def: 'dragon', school: 'psychic',
    row: 'back', roleTag: '秘境至高神', skillId: 'astral_rift', passiveId: 'gravity_crush',
    skillName: '终末星陨',
    skillDesc: '【魂匣至高大奖】不占神兽位！超远虚空射线+【虚空坍缩】黑洞聚爆统治全场！',
    range: 535, cd: 0.98, armor: 9, speed: 325, traits: ['aoe', 'crit', 'pierce', 'aura_def'],
    stages: [
      { name: '星界魔神', en: 'EclipseOverlord', sprite: 'eclipse_overlord', lvl: 50,  hp: 4250, dmg: 315, cost: 520,  catchCost: 520 },
      { name: '太初星神', en: 'PrimeEclipse',    sprite: 'eclipse_overlord', lvl: 100, hp: 10600,dmg: 730, cost: 1220, armor: 15 },
    ],
    mega: {
      name: 'MEGA·终末苍穹主宰', en: 'MegaEclipseOverlord', sprite: 'eclipse_overlord', lvl: 120,
      hp: 26800, dmg: 1780, cost: 2650, armor: 22, cd: 0.78,
    },
  });

  return { units, wildPools, legendaries, semiLegendaries, relicExclusives };
}

const BUILT = buildRoster();

export const UNITS = BUILT.units;
export const WILD_POOLS = BUILT.wildPools;
export const LEGENDARIES = BUILT.legendaries;
export const SEMI_LEGENDARIES = BUILT.semiLegendaries;
export const RELIC_EXCLUSIVES = BUILT.relicExclusives;

// Full candidate pool of 31 MEGA evolution formulas — each match randomly rolls STRICTLY 8!
export const MEGA_ALTAR_POOL = Object.values(UNITS)
  .filter(u => u.isMaxNormal && u.megaId && UNITS[u.megaId])
  .map(u => {
    const baseUnit = UNITS[`${u.family}_1`];
    return {
      family: u.family,
      needId: u.id,
      needName: u.name,
      megaId: u.megaId,
      megaName: UNITS[u.megaId].name,
      el: u.atk,
      isLv1Core: Boolean(baseUnit && baseUnit.lvl === 1 && !baseUnit.relicOnly),
      isElite: Boolean(u.legendary || u.semiLegendary || u.relicOnly),
      isRelic: Boolean(u.relicOnly),
    };
  });

export const MEGA_ALTAR_SLOTS = ELEMENT_CYCLE.map(elKey =>
  MEGA_ALTAR_POOL.filter(c => c.el === elKey)
);

// Gentle-Start, Smooth Slow-Burn Wave 10+ Central Plaza Boss Roster (12 curated tiers, ~1.26x/wave)!
// Wave 10 first boss is approachable & rewarding (5,200 HP, -2 lives) so players enjoy slow-burn progression climbing deeper every wave!
export const PLAZA_BOSS_ROSTER = [
  { typeId: 'magma_brute_2',         title: '一阶·魔窟斥候',   hp: 5200,   dmg: 100,  armor: 4,  goldReward: 260,  leakLives: 2 },
  { typeId: 'frost_golem_2',         title: '二阶·霜岩守卫',   hp: 6800,   dmg: 125,  armor: 6,  goldReward: 310,  leakLives: 2 },
  { typeId: 'magma_brute_3',         title: '三阶·炎魔统领',   hp: 9000,   dmg: 158,  armor: 8,  goldReward: 370,  leakLives: 2 },
  { typeId: 'frost_golem_3',         title: '四阶·永冬巨像',   hp: 12000,  dmg: 198,  armor: 10, goldReward: 440,  leakLives: 2 },
  { typeId: 'thunder_drake_2',       title: '五阶·暴雷魔龙',   hp: 16000,  dmg: 248,  armor: 12, goldReward: 520,  leakLives: 3 },
  { typeId: 'inferno_wyrm_2',        title: '六阶·炼狱炎龙王', hp: 21500,  dmg: 310,  armor: 14, goldReward: 620,  leakLives: 3 },
  { typeId: 'frost_phoenix_2',       title: '七阶·绝零冰凰皇', hp: 28800,  dmg: 385,  armor: 16, goldReward: 740,  leakLives: 3 },
  { typeId: 'obsidian_god_2',        title: '八阶·黑曜战神',   hp: 38500,  dmg: 475,  armor: 19, goldReward: 880,  leakLives: 4 },
  { typeId: 'chrono_dragon_2',       title: '九阶·太古星龙',   hp: 51000,  dmg: 585,  armor: 21, goldReward: 1040, leakLives: 4 },
  { typeId: 'iron_titan_mega',       title: '十阶·MEGA苍岩神', hp: 68000,  dmg: 720,  armor: 24, goldReward: 1240, leakLives: 4 },
  { typeId: 'ash_imp_mega',          title: '十一阶·MEGA炎帝', hp: 90000,  dmg: 880,  armor: 27, goldReward: 1480, leakLives: 5 },
  { typeId: 'eclipse_overlord_mega', title: '终末·苍穹星神',   hp: 118000, dmg: 1080, armor: 30, goldReward: 1750, leakLives: 6 },
];

// Progressive Survival Wave Bosses (30 curated waves: Lv.1 swarms -> Stage 2 -> Lv.100 MAX -> MEGA Boss Climax!)
export const SURVIVAL_WAVES = [
  'ember_hound_1', 'glacier_drake_1', 'mag_coil_1', 'thorn_ent_1', 'void_wraith_1',
  'fist_monk_1', 'sky_hawk_1', 'volt_orb_1', 'tide_crab_1', 'cinder_fox_1',
  'venom_hydra_2', 'frost_golem_2', 'mag_coil_2', 'ash_imp_2', 'astral_mage_2',
  'iron_titan_2', 'war_bear_2', 'spark_lynx_2', 'abyss_siren_2', 'magma_brute_2',
  'thunder_drake_1', 'glacial_wolf_1', 'flame_phoenix_1', 'astral_dragon_1', 'steel_serpent_1',
  'mag_coil_3', 'frost_golem_3', 'ash_imp_3', 'frost_golem_mega', 'eclipse_overlord_mega',
];

// Export compact family list for the in-game Creature Codex / Mega Evolution Guide!
export const CODEX_FAMILIES = Object.values(UNITS).filter(u => u.stage === 1 && !u.isMega);

