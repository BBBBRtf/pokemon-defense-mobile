// 100% Original Dark-Fantasy Roster & Tactical Rules
// 《暗渊灵契 · 遗迹决斗》 ABYSSAL PACT: RELIC DUEL
// 38 Original Creature Families · 110+ Evolution Stages · Every Unit Has a Distinct Role & Signature Skill!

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

export const BERRY_TECH_TYPES = [
  { key: 'hp',    zh: '生命强化', desc: '+5% 最大生命', baseCost: 120, stepCost: 60, maxLvl: 10 },
  { key: 'armor', zh: '护甲锻造', desc: '+2 护甲减伤', baseCost: 120, stepCost: 60, maxLvl: 10 },
  { key: 'aspd',  zh: '狂热攻速', desc: '+6% 攻击速度', baseCost: 140, stepCost: 70, maxLvl: 10 },
  { key: 'mspd',  zh: '疾风移速', desc: '+35 移动速度', baseCost: 100, stepCost: 50, maxLvl: 10 },
];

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

// Compact family builder -> generates clean, balanced multi-stage evolution trees!
function buildRoster() {
  const units = {};
  const wildPools = {
    normal: [], lightning: [], water: [], fire: [], grass: [], psychic: [], fighter: [],
  };
  const legendaries = [];
  const semiLegendaries = [];
  const relicExclusives = [];

  function addFamily(cfg) {
    const ids = cfg.stages.map((_, i) => `${cfg.family}_${i + 1}`);
    cfg.stages.forEach((st, i) => {
      const id = ids[i];
      const next = i < ids.length - 1 ? [ids[i + 1]] : [];
      const hp = st.hp;
      const dmg = st.dmg;
      const cd = st.cd ?? cfg.cd;
      const catchRate = cfg.semiLegendary ? 18 : 100;
      units[id] = {
        id,
        family: cfg.family,
        stage: i + 1,
        maxStage: cfg.stages.length,
        name: st.name,
        en: st.en || cfg.family,
        sprite: st.sprite || cfg.sprite,
        school: cfg.school || cfg.atk,
        atk: cfg.atk,
        def: st.def || cfg.def || cfg.atk,
        row: cfg.row,
        roleTag: cfg.roleTag,
        skillId: cfg.skillId,
        skillName: cfg.skillName,
        skillDesc: cfg.skillDesc,
        lvl: st.lvl,
        hp,
        dmg,
        dps: Math.round(dmg / Math.max(0.25, cd)),
        armor: st.armor ?? cfg.armor ?? 2,
        range: st.range ?? cfg.range,
        cd,
        speed: st.speed ?? cfg.speed ?? 270,
        catchCost: st.catchCost ?? st.cost,
        catchRate,
        cost: st.cost,
        next,
        traits: st.traits || cfg.traits || [],
        legendary: Boolean(cfg.legendary),
        semiLegendary: Boolean(cfg.semiLegendary),
        relicOnly: Boolean(cfg.relicOnly),
      };
    });

    const firstId = ids[0];
    if (cfg.legendary) {
      legendaries.push({ id: firstId, weight: cfg.weight || 10 });
    } else if (cfg.relicOnly) {
      relicExclusives.push(firstId);
    } else if (cfg.pool && wildPools[cfg.pool]) {
      wildPools[cfg.pool].push({ id: firstId, weight: cfg.weight || 24 });
      if (cfg.semiLegendary) semiLegendaries.push(firstId);
    }
    return ids;
  }

  // =========================================================================
  // 1. ⚡ 雷霆系 (LIGHTNING) — 4 Wild Families + 1 Semi-Mythic + 1 Mythic
  // =========================================================================
  addFamily({
    family: 'mag_coil', pool: 'lightning', atk: 'lightning', school: 'lightning',
    row: 'mid', roleTag: '雷网群攻', skillId: 'tesla_spray',
    skillName: '弧光雷网',
    skillDesc: '每次攻击向周围散射4~6道连锁闪电群电敌军，放中排电穿整片阵型！',
    range: 340, cd: 1.35, armor: 3, speed: 255, traits: ['aoe'],
    stages: [
      { name: '磁暴魔偶', en: 'MagCoil',    sprite: 'mag_coil',     lvl: 1,  hp: 340,  dmg: 24,  cost: 70,  catchCost: 70 },
      { name: '弧光磁核', en: 'ArcCore',    sprite: 'mag_coil',     lvl: 22, hp: 920,  dmg: 68,  cost: 220 },
      { name: '雷穹磁神', en: 'ArcOverlord',sprite: 'arc_overlord', lvl: 48, hp: 2350, dmg: 168, cost: 540, armor: 6 },
      { name: '超载电磁帝',en: 'TeslaApex', sprite: 'arc_overlord', lvl: 78, hp: 5200, dmg: 350, cost: 1180, armor: 9 },
    ],
  });

  addFamily({
    family: 'volt_orb', pool: 'lightning', atk: 'lightning', school: 'lightning',
    row: 'front', roleTag: '自爆核弹', skillId: 'death_nova',
    skillName: '过载自爆',
    skillDesc: '高速冲前排吃伤害，阵亡瞬间引爆电磁超新星重创并麻痹周围所有敌人！',
    range: 115, cd: 1.25, armor: 2, speed: 340, traits: ['explode', 'aoe'],
    stages: [
      { name: '雷核爆球', en: 'VoltOrb',    sprite: 'volt_orb', lvl: 1,  hp: 390,  dmg: 20,  cost: 60,  catchCost: 60 },
      { name: '裂变电球', en: 'FissionOrb', sprite: 'volt_orb', lvl: 20, hp: 1120, dmg: 52,  cost: 190 },
      { name: '聚变雷神球',en: 'FusionOrb', sprite: 'volt_orb', lvl: 45, hp: 2950, dmg: 125, cost: 480, armor: 5 },
    ],
  });

  addFamily({
    family: 'spark_lynx', pool: 'lightning', atk: 'lightning', school: 'lightning',
    row: 'mid', roleTag: '闪现刺客', skillId: 'blink_strike',
    skillName: '雷闪突袭',
    skillDesc: '满能化雷瞬移直切敌方后排脆皮，爆发2.2倍暴击雷刃秒杀敌方输出！',
    range: 130, cd: 0.92, armor: 1, speed: 350, traits: ['blink', 'crit'],
    stages: [
      { name: '迅雷影豹', en: 'SparkLynx',  sprite: 'spark_lynx', lvl: 1,  hp: 270,  dmg: 29,  cost: 65,  catchCost: 65 },
      { name: '雷刃猎豹', en: 'VoltPard',   sprite: 'spark_lynx', lvl: 22, hp: 760,  dmg: 82,  cost: 210 },
      { name: '疾风雷帝', en: 'StormLynx',  sprite: 'spark_lynx', lvl: 48, hp: 1880, dmg: 205, cost: 520, cd: 0.82 },
    ],
  });

  addFamily({
    family: 'storm_totem', pool: 'lightning', atk: 'lightning', school: 'lightning',
    row: 'back', roleTag: '攻速光环', skillId: 'aura_haste',
    skillName: '雷霆战吼',
    skillDesc: '放队伍中后排为附近友军提供+30%攻速光环，满能召唤天雷光柱轰炸敌群！',
    range: 460, cd: 1.4, armor: 1, speed: 245, traits: ['aura_atk'],
    stages: [
      { name: '雷鸣图腾', en: 'StormTotem', sprite: 'storm_totem', lvl: 1,  hp: 290,  dmg: 22,  cost: 75,  catchCost: 75 },
      { name: '唤雷祭司', en: 'BoltShaman', sprite: 'storm_totem', lvl: 24, hp: 820,  dmg: 62,  cost: 230 },
      { name: '天罚先知', en: 'TempestSeer',sprite: 'storm_totem', lvl: 50, hp: 2050, dmg: 158, cost: 560 },
    ],
  });

  addFamily({
    family: 'thunder_drake', pool: 'lightning', weight: 9, semiLegendary: true,
    atk: 'lightning', def: 'dragon', school: 'lightning',
    row: 'mid', roleTag: '稀有雷龙', skillId: 'tesla_spray',
    skillName: '龙雷狂潮',
    skillDesc: '稀有龙甲雷兽（18%捕率），龙甲抗火且每次攻击放出巨型连锁雷电！',
    range: 360, cd: 1.15, armor: 5, speed: 300, traits: ['aoe', 'crit'],
    stages: [
      { name: '暴风雷龙', en: 'ThunderDrake', sprite: 'thunder_drake', lvl: 25, hp: 1450, dmg: 112, cost: 340, catchCost: 340 },
      { name: '太古雷翼龙',en: 'VoltWyvern',  sprite: 'thunder_drake', lvl: 58, hp: 3600, dmg: 265, cost: 820, armor: 8 },
    ],
  });

  addFamily({
    family: 'storm_roc', legendary: true, atk: 'lightning', school: 'lightning',
    row: 'mid', roleTag: '神兽天罚', skillId: 'sky_thunder',
    skillName: '九天雷劫',
    skillDesc: '【太古神兽】普攻3连跳连锁闪电，大招连降4道天雷光柱全屏轰穿并麻痹敌军！',
    range: 460, cd: 1.05, armor: 7, speed: 325, traits: ['aoe', 'stun'],
    stages: [
      { name: '天穹雷鹏', en: 'StormRoc',   sprite: 'storm_roc', lvl: 35, hp: 3200, dmg: 225, cost: 1550, catchCost: 1550 },
      { name: '苍穹雷皇', en: 'ThunderKing',sprite: 'storm_roc', lvl: 80, hp: 8200, dmg: 540, cost: 1950, armor: 12 },
    ],
  });

  // =========================================================================
  // 2. ❄️💧 霜水系 (WATER / ICE) — 4 Wild + 1 Semi-Mythic + 1 Mythic (冰凰!)
  // =========================================================================
  addFamily({
    family: 'frost_golem', pool: 'water', atk: 'water', school: 'ice',
    row: 'front', roleTag: '反制冰冻', skillId: 'counter_freeze',
    skillName: '寒冰反甲',
    skillDesc: '重甲顶前排！敌人只要打它就会触发寒冰反制被直接冻成冰块定身1.3秒！',
    range: 115, cd: 1.45, armor: 6, speed: 235, traits: ['freeze', 'slow', 'shield'],
    stages: [
      { name: '寒霜晶卫', en: 'FrostGolem',  sprite: 'frost_golem',  lvl: 1,  hp: 460,  dmg: 21,  cost: 75,  catchCost: 75 },
      { name: '极冰魔像', en: 'GlacierGuard',sprite: 'frost_golem',  lvl: 22, hp: 1320, dmg: 56,  cost: 230, armor: 9 },
      { name: '永冻堡垒', en: 'Permafrost',  sprite: 'tide_turtle',  lvl: 48, hp: 3450, dmg: 138, cost: 560, armor: 13 },
      { name: '极寒晶神', en: 'CryoCitadel', sprite: 'tidal_warden', lvl: 78, hp: 7400, dmg: 280, cost: 1200, armor: 17 },
    ],
  });

  addFamily({
    family: 'glacier_drake', pool: 'water', atk: 'water', school: 'ice',
    row: 'mid', roleTag: '冰刺群控', skillId: 'frost_spikes',
    skillName: '极地冰刺',
    skillDesc: '远程发射冰晶长矛并在敌群脚下召出破土冰刺阵，群体冰冻减速压制冲锋！',
    range: 390, cd: 1.32, armor: 3, speed: 260, traits: ['aoe', 'slow', 'freeze'],
    stages: [
      { name: '冰刺幼兽', en: 'GlacierCub',  sprite: 'glacier_drake', lvl: 1,  hp: 330,  dmg: 25,  cost: 65,  catchCost: 65 },
      { name: '凛冬霜兽', en: 'RimeBeast',   sprite: 'glacier_drake', lvl: 22, hp: 910,  dmg: 68,  cost: 210 },
      { name: '极寒冰兽王',en: 'FrostKing',  sprite: 'glacier_drake', lvl: 48, hp: 2380, dmg: 172, cost: 520, armor: 6 },
    ],
  });

  addFamily({
    family: 'tide_crab', pool: 'water', atk: 'water', school: 'water',
    row: 'front', roleTag: '击退前排', skillId: 'tidal_push',
    skillName: '怒涛击退',
    skillDesc: '硬汉前排！挥舞巨螯掀起怒涛水浪将敌军大幅击退，保护己方后排安稳输出！',
    range: 125, cd: 1.3, armor: 5, speed: 255, traits: ['push', 'aoe'],
    stages: [
      { name: '沧澜钳魔', en: 'TideCrab',    sprite: 'tide_crab',    lvl: 1,  hp: 430,  dmg: 24,  cost: 60,  catchCost: 60 },
      { name: '深海霸蟹', en: 'AbyssCrab',   sprite: 'tide_crab',    lvl: 20, hp: 1220, dmg: 65,  cost: 195, armor: 7 },
      { name: '潮汐巨螯', en: 'TidalWarden', sprite: 'tidal_warden', lvl: 46, hp: 3150, dmg: 158, cost: 490, armor: 11 },
    ],
  });

  addFamily({
    family: 'abyss_siren', pool: 'water', atk: 'water', school: 'water',
    row: 'back', roleTag: '穿透水炮', skillId: 'hydro_beam',
    skillName: '极光水炮',
    skillDesc: '超远射程站在最安全后排，发射直线高压水炮贯穿一条线上的多名敌人！',
    range: 520, cd: 1.38, armor: 1, speed: 265, traits: ['pierce', 'aoe'],
    stages: [
      { name: '潮歌海妖', en: 'AbyssSiren',  sprite: 'abyss_siren', lvl: 1,  hp: 265,  dmg: 28,  cost: 65,  catchCost: 65 },
      { name: '沧渊水灵', en: 'TideOracle',  sprite: 'abyss_siren', lvl: 22, hp: 740,  dmg: 79,  cost: 215 },
      { name: '极光海后', en: 'AuroraQueen', sprite: 'abyss_siren', lvl: 48, hp: 1850, dmg: 198, cost: 530 },
    ],
  });

  addFamily({
    family: 'glacial_wolf', pool: 'water', weight: 9, semiLegendary: true,
    atk: 'water', def: 'water', school: 'ice',
    row: 'mid', roleTag: '稀有霜狼', skillId: 'frost_spikes',
    skillName: '冰霜风暴',
    skillDesc: '稀有霜系精英（18%捕率），高攻速扑袭发射双倍冰矛并持续冰封敌群！',
    range: 380, cd: 1.08, armor: 4, speed: 315, traits: ['freeze', 'slow', 'crit'],
    stages: [
      { name: '凛冬霜狼', en: 'GlacialWolf', sprite: 'glacial_wolf',      lvl: 24, hp: 1380, dmg: 108, cost: 330, catchCost: 330 },
      { name: '渊海魔蛟', en: 'Leviathan',   sprite: 'leviathan_serpent', lvl: 56, hp: 3550, dmg: 260, cost: 810, armor: 8 },
    ],
  });

  addFamily({
    family: 'frost_phoenix', legendary: true, atk: 'water', school: 'ice',
    row: 'front', roleTag: '神兽反冻', skillId: 'phoenix_freeze',
    skillName: '霜翼反冻·绝对零度',
    skillDesc: '【太古神兽】敌人只要敢打冰凰，立刻被霜翼反制彻底冰封成冰块定身1.6秒！大招全屏暴风雪！',
    range: 340, cd: 1.15, armor: 8, speed: 300, traits: ['freeze', 'slow', 'aoe'],
    stages: [
      { name: '霜翼冰凰', en: 'FrostPhoenix', sprite: 'frost_phoenix', lvl: 35, hp: 3550, dmg: 205, cost: 1650, catchCost: 1650 },
      { name: '永冬冰凰王',en: 'CryoSovereign',sprite: 'frost_phoenix', lvl: 80, hp: 9100, dmg: 495, cost: 2050, armor: 14 },
    ],
  });

  // =========================================================================
  // 3. 🔥 烈焰系 (FIRE) — 4 Wild + 1 Semi-Mythic + 1 Mythic
  // =========================================================================
  addFamily({
    family: 'ember_hound', pool: 'fire', atk: 'fire', school: 'fire',
    row: 'mid', roleTag: '扇形吐息', skillId: 'flame_breath',
    skillName: '烈焰扇息',
    skillDesc: '中前排火焰先锋！喷出宽幅烈焰扇形吐息同时灼烧多名敌人并烧黑地面！',
    range: 245, cd: 1.25, armor: 3, speed: 305, traits: ['aoe', 'burn'],
    stages: [
      { name: '炎牙魔犬', en: 'EmberHound',  sprite: 'ember_hound',  lvl: 1,  hp: 360,  dmg: 26,  cost: 65,  catchCost: 65 },
      { name: '炼狱火狼', en: 'HellWolf',    sprite: 'ember_drake',  lvl: 22, hp: 990,  dmg: 74,  cost: 215 },
      { name: '焚天炎狮', en: 'InfernoLion', sprite: 'inferno_lion', lvl: 48, hp: 2580, dmg: 185, cost: 540, armor: 6 },
      { name: '炽日炎皇狮',en: 'SolarLion',  sprite: 'inferno_lion', lvl: 78, hp: 5600, dmg: 385, cost: 1180, armor: 9 },
    ],
  });

  addFamily({
    family: 'magma_brute', pool: 'fire', atk: 'fire', school: 'fire',
    row: 'front', roleTag: '熔岩火海', skillId: 'lava_pool',
    skillName: '熔岩地火',
    skillDesc: '高血火焰前排！砸地与受击都在脚下涌出沸腾岩浆池，持续炙烤所有近战敌军！',
    range: 120, cd: 1.48, armor: 5, speed: 230, traits: ['burn', 'aoe', 'thorns'],
    stages: [
      { name: '熔岩魔怪', en: 'MagmaBrute',   sprite: 'magma_brute',  lvl: 1,  hp: 470,  dmg: 23,  cost: 70,  catchCost: 70 },
      { name: '焦岩巨像', en: 'VolcanicHulk', sprite: 'magma_brute',  lvl: 22, hp: 1360, dmg: 62,  cost: 220, armor: 8 },
      { name: '火山熔核王',en: 'ForgeKnight', sprite: 'forge_knight', lvl: 48, hp: 3500, dmg: 152, cost: 550, armor: 12 },
    ],
  });

  addFamily({
    family: 'cinder_fox', pool: 'fire', atk: 'fire', school: 'fire',
    row: 'back', roleTag: '陨石爆燃', skillId: 'fire_meteor',
    skillName: '爆炎陨石',
    skillDesc: '后排烈焰炮台！远程连射追踪火球，满能从天召唤炽焰陨石轰爆整片敌阵！',
    range: 510, cd: 1.32, armor: 1, speed: 285, traits: ['aoe', 'burn'],
    stages: [
      { name: '赤焰灵狐', en: 'CinderFox',  sprite: 'cinder_fox', lvl: 1,  hp: 265,  dmg: 29,  cost: 65,  catchCost: 65 },
      { name: '炽尾妖狐', en: 'BlazeFox',   sprite: 'cinder_fox', lvl: 22, hp: 740,  dmg: 82,  cost: 215 },
      { name: '九炎神狐', en: 'NineFlame',  sprite: 'cinder_fox', lvl: 48, hp: 1860, dmg: 208, cost: 530 },
    ],
  });

  addFamily({
    family: 'ash_imp', pool: 'fire', atk: 'fire', school: 'fire',
    row: 'back', roleTag: '熔甲破防', skillId: 'burn_shred',
    skillName: '熔甲炎弹',
    skillDesc: '坦克克星！火焰魔弹命中大幅削减敌人护甲并附加高额燃烧，专融重甲前排！',
    range: 460, cd: 1.28, armor: 1, speed: 270, traits: ['pierce', 'burn'],
    stages: [
      { name: '灰烬火灵', en: 'AshImp',      sprite: 'ash_imp', lvl: 1,  hp: 255,  dmg: 27,  cost: 60,  catchCost: 60 },
      { name: '烈炎魔导', en: 'PyroWarlock', sprite: 'ash_imp', lvl: 20, hp: 720,  dmg: 78,  cost: 200 },
      { name: '焚魂法师', en: 'CinderLich',  sprite: 'ash_imp', lvl: 46, hp: 1800, dmg: 196, cost: 500 },
    ],
  });

  addFamily({
    family: 'flame_phoenix', pool: 'fire', weight: 9, semiLegendary: true,
    atk: 'fire', def: 'fire', school: 'fire',
    row: 'mid', roleTag: '稀有火凰', skillId: 'fire_meteor',
    skillName: '涅槃火雨',
    skillDesc: '稀有火系圣鸟（18%捕率），阵亡触发一次涅槃重生并降下毁灭烈焰陨石！',
    range: 410, cd: 1.15, armor: 4, speed: 320, traits: ['revive', 'burn', 'aoe'],
    stages: [
      { name: '炽翼火凰', en: 'FlamePhoenix', sprite: 'flame_phoenix', lvl: 25, hp: 1360, dmg: 110, cost: 340, catchCost: 340 },
      { name: '不死焚凰', en: 'SolarPhoenix', sprite: 'flame_phoenix', lvl: 58, hp: 3450, dmg: 268, cost: 820, armor: 7 },
    ],
  });

  addFamily({
    family: 'inferno_wyrm', legendary: true, atk: 'fire', def: 'dragon', school: 'dragon',
    row: 'mid', roleTag: '神兽龙焰', skillId: 'dragon_inferno',
    skillName: '灭世龙焰',
    skillDesc: '【太古神兽】真龙抗性，宽幅赤金龙息横扫全场，留下大片沸腾焦土焚毁一切！',
    range: 380, cd: 1.12, armor: 8, speed: 300, traits: ['aoe', 'burn'],
    stages: [
      { name: '炼狱炎龙', en: 'InfernoWyrm',  sprite: 'inferno_wyrm', lvl: 35, hp: 3450, dmg: 235, cost: 1600, catchCost: 1600 },
      { name: '灭世熔炎龙',en: 'CataclysmWyrm',sprite: 'inferno_wyrm', lvl: 80, hp: 8800, dmg: 565, cost: 2000, armor: 13 },
    ],
  });

  // =========================================================================
  // 4. 🌿☠ 翠毒系 (GRASS / POISON) — 4 Wild + 1 Semi-Mythic + 1 Mythic
  // =========================================================================
  addFamily({
    family: 'thorn_ent', pool: 'grass', atk: 'grass', school: 'grass',
    row: 'front', roleTag: '反伤重生', skillId: 'thorn_regen',
    skillName: '荆棘再生',
    skillDesc: '不死肉盾！自带持续回血与25%荆棘反伤，首次阵亡还会满血复活再战！',
    range: 120, cd: 1.5, armor: 6, speed: 225, traits: ['regen', 'thorns', 'revive'],
    stages: [
      { name: '荆棘树卫', en: 'ThornEnt',      sprite: 'thorn_ent',      lvl: 1,  hp: 480,  dmg: 20,  cost: 75,  catchCost: 75 },
      { name: '铁木树魔', en: 'Ironbark',      sprite: 'thorn_ent',      lvl: 22, hp: 1380, dmg: 54,  cost: 230, armor: 9 },
      { name: '古森巨树人',en: 'AncientTreant', sprite: 'ancient_treant', lvl: 48, hp: 3650, dmg: 132, cost: 560, armor: 13 },
    ],
  });

  addFamily({
    family: 'venom_hydra', pool: 'grass', atk: 'grass', school: 'poison',
    row: 'mid', roleTag: '剧毒沼泽', skillId: 'venom_cloud',
    skillName: '剧毒新星',
    skillDesc: '中排持续AOE！喷吐大范围腐蚀毒雾，持续毒伤圈内所有敌军并削弱护甲！',
    range: 360, cd: 1.35, armor: 2, speed: 265, traits: ['aoe', 'pierce'],
    stages: [
      { name: '毒牙幼蛇', en: 'VenomSerpent', sprite: 'venom_hydra', lvl: 1,  hp: 330,  dmg: 25,  cost: 65,  catchCost: 65 },
      { name: '腐液毒蟒', en: 'BlightViper',  sprite: 'venom_hydra', lvl: 22, hp: 920,  dmg: 70,  cost: 210 },
      { name: '蚀渊九头蛇',en: 'VenomHydra',  sprite: 'venom_hydra', lvl: 48, hp: 2380, dmg: 175, cost: 520, armor: 5 },
    ],
  });

  addFamily({
    family: 'blade_mantis', pool: 'grass', atk: 'grass', school: 'grass',
    row: 'front', roleTag: '吸血暴击', skillId: 'leaf_vamp',
    skillName: '嗜血飞叶',
    skillDesc: '高速近战收割机！超高攻速与暴击，伤害的35%转为自身生命，越砍越满血！',
    range: 130, cd: 0.88, armor: 2, speed: 335, traits: ['crit', 'regen'],
    stages: [
      { name: '翠刃螳螂', en: 'BladeMantis', sprite: 'blade_mantis',   lvl: 1,  hp: 310,  dmg: 27,  cost: 65,  catchCost: 65 },
      { name: '毒刃魔蝎', en: 'VenomScorpion',sprite: 'venom_scorpion',lvl: 22, hp: 860,  dmg: 76,  cost: 215 },
      { name: '影叶刀圣', en: 'JadeReaper',  sprite: 'blade_mantis',   lvl: 48, hp: 2180, dmg: 194, cost: 530, cd: 0.78 },
    ],
  });

  addFamily({
    family: 'bloom_spirit', pool: 'grass', atk: 'grass', school: 'grass',
    row: 'back', roleTag: '群体治疗', skillId: 'ally_heal',
    skillName: '生命甘露',
    skillDesc: '核心奶妈放后排！不断发射翡翠光链治疗血量最低的2~3名友军，大幅保前排！',
    range: 490, cd: 1.45, armor: 1, speed: 250, traits: ['heal', 'regen'],
    stages: [
      { name: '灵花祭司', en: 'BloomSpirit', sprite: 'bloom_spirit', lvl: 1,  hp: 280,  dmg: 18,  cost: 70,  catchCost: 70 },
      { name: '圣林花仙', en: 'GroveDryad',  sprite: 'bloom_spirit', lvl: 22, hp: 790,  dmg: 48,  cost: 220 },
      { name: '生命之母', en: 'LifeOracle',  sprite: 'bloom_spirit', lvl: 48, hp: 2050, dmg: 120, cost: 540 },
    ],
  });

  addFamily({
    family: 'emerald_wyrm', pool: 'grass', weight: 9, semiLegendary: true,
    atk: 'grass', def: 'dragon', school: 'grass',
    row: 'mid', roleTag: '稀有森龙', skillId: 'leaf_vamp',
    skillName: '苍翠风暴',
    skillDesc: '稀有翠绿天龙（18%捕率），龙甲高抗+漫天飞叶风暴群体吸血续航拉满！',
    range: 360, cd: 1.12, armor: 5, speed: 310, traits: ['aoe', 'regen', 'crit'],
    stages: [
      { name: '翡翠天龙', en: 'EmeraldWyrm', sprite: 'emerald_wyrm', lvl: 25, hp: 1480, dmg: 106, cost: 340, catchCost: 340 },
      { name: '苍穹翠龙', en: 'JadeDragon',  sprite: 'emerald_wyrm', lvl: 58, hp: 3750, dmg: 258, cost: 830, armor: 8 },
    ],
  });

  addFamily({
    family: 'verdant_lord', legendary: true, atk: 'grass', school: 'grass',
    row: 'mid', roleTag: '神兽复苏', skillId: 'forest_sanctuary',
    skillName: '森罗复苏',
    skillDesc: '【太古神兽】释放全屏飞叶风暴狂割敌军的同时，为全队持续群体治疗与复活护佑！',
    range: 440, cd: 1.18, armor: 7, speed: 295, traits: ['heal', 'aoe', 'revive'],
    stages: [
      { name: '森罗圣鹿', en: 'VerdantLord', sprite: 'verdant_lord', lvl: 35, hp: 3500, dmg: 195, cost: 1550, catchCost: 1550 },
      { name: '万木之王', en: 'ForestKing',  sprite: 'verdant_lord', lvl: 80, hp: 9000, dmg: 470, cost: 1950, armor: 12 },
    ],
  });

  // =========================================================================
  // 5. 👁 虚空超能系 (PSYCHIC / VOID) — 4 Wild + 1 Semi-Mythic + 1 Mythic
  // =========================================================================
  addFamily({
    family: 'void_wraith', pool: 'psychic', atk: 'psychic', school: 'psychic',
    row: 'front', roleTag: '闪避幽灵', skillId: 'phase_evade',
    skillName: '虚空相位',
    skillDesc: '闪避副坦！自带30%闪避一切普攻，暗影三连爪攻击附带吸血，极难被集火秒掉！',
    range: 135, cd: 1.15, armor: 3, speed: 300, traits: ['evade', 'regen'],
    stages: [
      { name: '幽冥影鬼', en: 'VoidWraith',  sprite: 'void_wraith', lvl: 1,  hp: 360,  dmg: 25,  cost: 65,  catchCost: 65 },
      { name: '暗影魔灵', en: 'ShadeFiend',  sprite: 'void_wraith', lvl: 22, hp: 1020, dmg: 70,  cost: 215 },
      { name: '深渊冥王', en: 'AbyssWraith', sprite: 'void_wraith', lvl: 48, hp: 2650, dmg: 178, cost: 530, armor: 6 },
    ],
  });

  addFamily({
    family: 'astral_mage', pool: 'psychic', atk: 'psychic', school: 'psychic',
    row: 'back', roleTag: '引力聚爆', skillId: 'void_vortex',
    skillName: '引力星爆',
    skillDesc: '后排团控法师！引导暗紫引力漩涡把周围敌人向中心吸聚，随后引爆双环星爆！',
    range: 500, cd: 1.4, armor: 1, speed: 260, traits: ['aoe'],
    stages: [
      { name: '星界学徒', en: 'AstralMage',  sprite: 'astral_mage', lvl: 1,  hp: 260,  dmg: 29,  cost: 70,  catchCost: 70 },
      { name: '秘法术士', en: 'VoidWarlock', sprite: 'astral_mage', lvl: 22, hp: 740,  dmg: 82,  cost: 220 },
      { name: '虚空大魔导',en: 'ArchVoid',   sprite: 'astral_mage', lvl: 48, hp: 1850, dmg: 205, cost: 540 },
    ],
  });

  addFamily({
    family: 'mind_eye', pool: 'psychic', atk: 'psychic', school: 'psychic',
    row: 'mid', roleTag: '破甲光环', skillId: 'aura_shred',
    skillName: '衰弱诅咒',
    skillDesc: '放中排压制敌军！散发暗紫诅咒光环降低大范围敌人护甲，让全队伤害暴涨！',
    range: 420, cd: 1.32, armor: 2, speed: 255, traits: ['aura_def', 'pierce'],
    stages: [
      { name: '魔瞳魔偶', en: 'MindEye',    sprite: 'permafrost_fortress', lvl: 1,  hp: 310,  dmg: 23,  cost: 70,  catchCost: 70 },
      { name: '裂魂之眼', en: 'SoulEye',    sprite: 'permafrost_fortress', lvl: 22, hp: 880,  dmg: 65,  cost: 215 },
      { name: '全知魔瞳', en: 'OmniEye',    sprite: 'permafrost_fortress', lvl: 48, hp: 2240, dmg: 165, cost: 530 },
    ],
  });

  addFamily({
    family: 'shadow_blade', pool: 'psychic', atk: 'psychic', school: 'psychic',
    row: 'mid', roleTag: '残血斩杀', skillId: 'execute_slash',
    skillName: '影杀处决',
    skillDesc: '冷血收割者！自动锁定血量低于40%的残血敌人瞬移触发2.5倍暗影处决斩！',
    range: 140, cd: 0.95, armor: 2, speed: 345, traits: ['blink', 'crit'],
    stages: [
      { name: '影刃刺客', en: 'ShadowBlade',  sprite: 'shadow_blade', lvl: 1,  hp: 275,  dmg: 30,  cost: 65,  catchCost: 65 },
      { name: '暗夜斩灵', en: 'DreadLich',    sprite: 'shadow_blade', lvl: 22, hp: 780,  dmg: 86,  cost: 220 },
      { name: '虚空影圣', en: 'VoidAssassin', sprite: 'shadow_blade', lvl: 48, hp: 1960, dmg: 218, cost: 540, cd: 0.85 },
    ],
  });

  addFamily({
    family: 'astral_dragon', pool: 'psychic', weight: 9, semiLegendary: true,
    atk: 'psychic', def: 'dragon', school: 'psychic',
    row: 'mid', roleTag: '稀有星龙', skillId: 'void_vortex',
    skillName: '星灵漩涡',
    skillDesc: '稀有星穹龙族（18%捕率），高闪避+大范围灵魂漩涡聚怪收割并吸取生命！',
    range: 360, cd: 1.15, armor: 5, speed: 315, traits: ['evade', 'aoe', 'regen'],
    stages: [
      { name: '星银圣龙', en: 'AstralDragon', sprite: 'astral_dragon', lvl: 25, hp: 1450, dmg: 112, cost: 345, catchCost: 345 },
      { name: '深渊星魔龙',en: 'VoidDragon',  sprite: 'astral_dragon', lvl: 58, hp: 3650, dmg: 272, cost: 840, armor: 8 },
    ],
  });

  addFamily({
    family: 'void_sovereign', legendary: true, atk: 'psychic', school: 'psychic',
    row: 'back', roleTag: '神兽星裂', skillId: 'astral_rift',
    skillName: '虚空裂界',
    skillDesc: '【太古神兽】超远射程释放贯穿战场的虚空紫金光束与引力星爆，群体破甲秒杀！',
    range: 520, cd: 1.12, armor: 6, speed: 300, traits: ['aoe', 'aura_def', 'pierce'],
    stages: [
      { name: '虚空主宰', en: 'VoidSovereign', sprite: 'void_sovereign', lvl: 35, hp: 3150, dmg: 245, cost: 1650, catchCost: 1650 },
      { name: '裂界星神', en: 'RiftLord',      sprite: 'void_sovereign', lvl: 80, hp: 7950, dmg: 590, cost: 2050, armor: 11 },
    ],
  });

  // =========================================================================
  // 6. ✊ 岩钢格斗系 (FIGHTER / ROCK) — 4 Wild + 1 Semi-Mythic + 1 Mythic
  // =========================================================================
  addFamily({
    family: 'iron_titan', pool: 'fighter', atk: 'fighter', school: 'fighter',
    row: 'front', roleTag: '震地自爆', skillId: 'quake_slam',
    skillName: '裂地重击',
    skillDesc: '前排控场重坦！砸裂地面造成范围眩晕，进化至3阶更附带临死震地自爆！',
    range: 120, cd: 1.55, armor: 6, speed: 220, traits: ['stun', 'aoe'],
    stages: [
      { name: '碎岩傀儡', en: 'RockGolem',    sprite: 'iron_titan',     lvl: 1,  hp: 470,  dmg: 23,  cost: 70,  catchCost: 70 },
      { name: '重甲巨岩', en: 'IronTitan',    sprite: 'iron_titan',     lvl: 22, hp: 1350, dmg: 62,  cost: 225, armor: 9 },
      { name: '裂地泰坦', en: 'QuakeColossus',sprite: 'quake_colossus', lvl: 48, hp: 3600, dmg: 158, cost: 560, armor: 13, traits: ['stun', 'aoe', 'explode'] },
    ],
  });

  addFamily({
    family: 'steel_behemoth', pool: 'fighter', atk: 'fighter', school: 'fighter',
    row: 'front', roleTag: '绝对铁壁', skillId: 'iron_wall',
    skillName: '黄金铁壁',
    skillDesc: '全游戏最高护甲主坦！满能开启黄金护盾吸收海量伤害，稳稳兜住敌方火力！',
    range: 115, cd: 1.5, armor: 9, speed: 230, traits: ['shield'],
    stages: [
      { name: '玄铁甲虫', en: 'SteelBeetle',  sprite: 'steel_behemoth', lvl: 1,  hp: 490,  dmg: 19,  cost: 70,  catchCost: 70 },
      { name: '钢甲战兽', en: 'IronRhino',    sprite: 'steel_behemoth', lvl: 22, hp: 1460, dmg: 50,  cost: 225, armor: 13 },
      { name: '钢铁巨神兵',en: 'SteelColossus',sprite: 'steel_behemoth', lvl: 48, hp: 3950, dmg: 124, cost: 560, armor: 18 },
    ],
  });

  addFamily({
    family: 'fist_monk', pool: 'fighter', atk: 'fighter', school: 'fighter',
    row: 'front', roleTag: '崩山连拳', skillId: 'breaker_combo',
    skillName: '崩山连拳',
    skillDesc: '近战狂暴战士！攻速极快且拳拳高暴击，大招轰出三段裂地重拳震晕强敌！',
    range: 125, cd: 0.96, armor: 3, speed: 300, traits: ['crit', 'stun'],
    stages: [
      { name: '斗气武徒', en: 'FistMonk',     sprite: 'fist_monk', lvl: 1,  hp: 360,  dmg: 28,  cost: 65,  catchCost: 65 },
      { name: '破军拳魔', en: 'BrawlerDemon', sprite: 'fist_monk', lvl: 22, hp: 1020, dmg: 80,  cost: 215 },
      { name: '崩山战神', en: 'WarAsura',     sprite: 'fist_monk', lvl: 48, hp: 2620, dmg: 204, cost: 540, cd: 0.86 },
    ],
  });

  addFamily({
    family: 'sand_wyrm', pool: 'fighter', atk: 'fighter', school: 'fighter',
    row: 'mid', roleTag: '穿甲破坦', skillId: 'armor_pierce',
    skillName: '地刺穿甲',
    skillDesc: '中排破甲猎手！骨刃地刺无视敌人60%护甲，专门撕碎敌方最肉的钢铁前排！',
    range: 290, cd: 1.22, armor: 3, speed: 295, traits: ['pierce', 'crit'],
    stages: [
      { name: '沙脊猎手', en: 'SandStalker', sprite: 'sand_wyrm', lvl: 1,  hp: 320,  dmg: 28,  cost: 65,  catchCost: 65 },
      { name: '裂沙龙兽', en: 'DuneDrake',   sprite: 'sand_wyrm', lvl: 22, hp: 890,  dmg: 79,  cost: 210 },
      { name: '荒漠地龙', en: 'SandWyrm',    sprite: 'sand_wyrm', lvl: 48, hp: 2300, dmg: 198, cost: 520, def: 'dragon' },
    ],
  });

  addFamily({
    family: 'steel_serpent', pool: 'fighter', weight: 9, semiLegendary: true,
    atk: 'fighter', def: 'fighter', school: 'fighter',
    row: 'front', roleTag: '稀有钢蟒', skillId: 'iron_wall',
    skillName: '玄钢护壁',
    skillDesc: '稀有锻钢巨蟒（18%捕率），巨额护盾+范围震地眩晕，一夫当关守住防线！',
    range: 135, cd: 1.28, armor: 10, speed: 260, traits: ['shield', 'stun', 'aoe'],
    stages: [
      { name: '玄钢巨蟒', en: 'SteelSerpent', sprite: 'steel_serpent', lvl: 25, hp: 1850, dmg: 96,  cost: 345, catchCost: 345 },
      { name: '陨铁霸蟒', en: 'IronWyrm',     sprite: 'steel_serpent', lvl: 58, hp: 4800, dmg: 235, cost: 840, armor: 15 },
    ],
  });

  addFamily({
    family: 'obsidian_god', legendary: true, atk: 'fighter', school: 'fighter',
    row: 'front', roleTag: '神兽震地', skillId: 'titan_cataclysm',
    skillName: '天崩地裂',
    skillDesc: '【太古神兽】终极泰坦主坦！超厚护甲+大招天崩地裂震碎大地并群体眩晕1.5秒！',
    range: 150, cd: 1.32, armor: 13, speed: 250, traits: ['stun', 'aoe', 'shield'],
    stages: [
      { name: '黑曜巨神', en: 'ObsidianGod', sprite: 'obsidian_god', lvl: 35, hp: 4300, dmg: 200, cost: 1600, catchCost: 1600 },
      { name: '苍岩泰坦王',en: 'TitanKing',  sprite: 'obsidian_god', lvl: 80, hp: 10800,dmg: 485, cost: 2000, armor: 20 },
    ],
  });

  // =========================================================================
  // 7. 🐾 荒兽普通系 (NORMAL) — 4 Wild + 1 Semi-Mythic + 1 Mythic
  // =========================================================================
  addFamily({
    family: 'sky_hawk', pool: 'normal', atk: 'normal', school: 'normal',
    row: 'back', roleTag: '极速连射', skillId: 'sonic_barrage',
    skillName: '音速连矢',
    skillDesc: '后排机关枪！超远射程+全游戏最快攻速，满能齐射5道钢羽箭疯狂倾泻火力！',
    range: 520, cd: 0.86, armor: 1, speed: 340, traits: ['crit'],
    stages: [
      { name: '苍穹猎鹰', en: 'SkyHawk',    sprite: 'sky_hawk', lvl: 1,  hp: 255,  dmg: 22,  cost: 60,  catchCost: 60 },
      { name: '疾风战隼', en: 'SteelFalcon',sprite: 'sky_hawk', lvl: 22, hp: 720,  dmg: 62,  cost: 205 },
      { name: '裂空神雕', en: 'StormEagle', sprite: 'sky_hawk', lvl: 48, hp: 1840, dmg: 158, cost: 510, cd: 0.76 },
    ],
  });

  addFamily({
    family: 'war_bear', pool: 'normal', atk: 'normal', school: 'normal',
    row: 'front', roleTag: '狂暴血坦', skillId: 'berserk_roar',
    skillName: '血怒咆哮',
    skillDesc: '越残越猛的狂战肉盾！血量越低攻速和吸血越高，残血反而越打越肉！',
    range: 120, cd: 1.28, armor: 4, speed: 255, traits: ['regen'],
    stages: [
      { name: '狂鬃巨熊', en: 'WarBear',    sprite: 'war_bear', lvl: 1,  hp: 465,  dmg: 24,  cost: 65,  catchCost: 65 },
      { name: '钢爪战熊', en: 'IronBear',   sprite: 'war_bear', lvl: 22, hp: 1340, dmg: 66,  cost: 215, armor: 7 },
      { name: '荒原兽王', en: 'DireUrsa',   sprite: 'war_bear', lvl: 48, hp: 3500, dmg: 168, cost: 530, armor: 10 },
    ],
  });

  addFamily({
    family: 'fang_wolf', pool: 'normal', atk: 'normal', school: 'normal',
    row: 'mid', roleTag: '猎群光环', skillId: 'aura_haste',
    skillName: '猎群嚎叫',
    skillDesc: '狼群领袖放中前排！为附近所有友军提供+30%攻速光环，自身高速撕裂暴击！',
    range: 145, cd: 1.05, armor: 3, speed: 335, traits: ['aura_atk', 'crit'],
    stages: [
      { name: '银牙幼狼', en: 'FangWolf',   sprite: 'fang_wolf', lvl: 1,  hp: 340,  dmg: 26,  cost: 70,  catchCost: 70 },
      { name: '苍月战狼', en: 'MoonWolf',   sprite: 'fang_wolf', lvl: 22, hp: 960,  dmg: 74,  cost: 220 },
      { name: '蚀月狼王', en: 'AlphaWolf',  sprite: 'fang_wolf', lvl: 48, hp: 2480, dmg: 186, cost: 540 },
    ],
  });

  addFamily({
    family: 'stone_wyvern', pool: 'normal', atk: 'normal', def: 'dragon', school: 'dragon',
    row: 'mid', roleTag: '裂风破甲', skillId: 'armor_pierce',
    skillName: '裂风俯冲',
    skillDesc: '古龙血脉飞龙！自带龙甲抗火、攻速快且攻击撕裂敌方护甲，全面压制！',
    range: 310, cd: 1.08, armor: 4, speed: 325, traits: ['pierce', 'crit'],
    stages: [
      { name: '古翼幼龙', en: 'StoneWyvern', sprite: 'stone_wyvern', lvl: 1,  hp: 345,  dmg: 27,  cost: 70,  catchCost: 70 },
      { name: '岩翼飞龙', en: 'FossilDrake', sprite: 'stone_wyvern', lvl: 24, hp: 980,  dmg: 78,  cost: 225 },
      { name: '暴风龙骑', en: 'GaleWyvern',  sprite: 'stone_wyvern', lvl: 50, hp: 2540, dmg: 196, cost: 550, armor: 7 },
    ],
  });

  addFamily({
    family: 'aurora_serpent', pool: 'normal', weight: 9, semiLegendary: true,
    atk: 'normal', def: 'normal', school: 'water',
    row: 'mid', roleTag: '稀有极光蛟', skillId: 'ally_heal',
    skillName: '极光赐福',
    skillDesc: '稀有极光海蛟（18%捕率），既能寒流减速敌军又能为附近友军持续群体回血！',
    range: 380, cd: 1.18, armor: 5, speed: 320, traits: ['heal', 'slow', 'aura_atk'],
    stages: [
      { name: '极光灵蛟', en: 'AuroraSerpent', sprite: 'aurora_serpent', lvl: 25, hp: 1460, dmg: 98,  cost: 340, catchCost: 340 },
      { name: '渊海鲸皇', en: 'AbyssOrca',     sprite: 'abyss_orca',     lvl: 58, hp: 3720, dmg: 240, cost: 820, armor: 8 },
    ],
  });

  addFamily({
    family: 'chrono_dragon', legendary: true, atk: 'normal', def: 'dragon', school: 'dragon',
    row: 'mid', roleTag: '神兽龙威', skillId: 'dragon_inferno',
    skillName: '太古龙威',
    skillDesc: '【太古神兽】时空苍龙！真龙护甲+全队攻速光环+大招毁灭赤金时空龙息！',
    range: 420, cd: 1.05, armor: 9, speed: 315, traits: ['aoe', 'aura_atk', 'crit'],
    stages: [
      { name: '太古苍龙', en: 'ChronoDragon', sprite: 'chrono_dragon', lvl: 35, hp: 3650, dmg: 230, cost: 1700, catchCost: 1700 },
      { name: '圣穹星龙', en: 'AstralDragon', sprite: 'chrono_dragon', lvl: 80, hp: 9300, dmg: 555, cost: 2150, armor: 15 },
    ],
  });

  // =========================================================================
  // 8. 🔮 秘境魂匣限定 (RELIC ORB HUNT EXCLUSIVES — 3 Special Families!)
  // =========================================================================
  addFamily({
    family: 'corrosive_maw', relicOnly: true, atk: 'grass', school: 'poison',
    row: 'mid', roleTag: '魂匣限定·毒潭', skillId: 'venom_cloud',
    skillName: '蚀骨酸潭',
    skillDesc: '【秘境魂匣限定】喷洒超大腐蚀酸雾，疯狂融化敌方护甲并造成巨额持续毒伤！',
    range: 360, cd: 1.22, armor: 4, speed: 265, traits: ['aoe', 'aura_def'],
    stages: [
      { name: '蚀骨魔花', en: 'CorrosiveMaw', sprite: 'corrosive_maw', lvl: 18, hp: 1050, dmg: 85,  cost: 220, catchCost: 220 },
      { name: '冥渊噬花', en: 'AbyssMaw',     sprite: 'corrosive_maw', lvl: 52, hp: 2850, dmg: 225, cost: 620, armor: 7 },
    ],
  });

  addFamily({
    family: 'plasma_mine', relicOnly: true, atk: 'lightning', school: 'lightning',
    row: 'front', roleTag: '魂匣限定·核爆', skillId: 'death_nova',
    skillName: '超新星核爆',
    skillDesc: '【秘境魂匣限定】终极前排自爆核弹！超高血量+阵亡触发毁天灭地电磁核爆！',
    range: 120, cd: 1.3, armor: 6, speed: 325, traits: ['explode', 'stun', 'aoe'],
    stages: [
      { name: '裂核晶偶', en: 'PlasmaMine',   sprite: 'plasma_mine', lvl: 20, hp: 1650, dmg: 76,  cost: 250, catchCost: 250 },
      { name: '超新星核偶',en: 'NovaCore',    sprite: 'plasma_mine', lvl: 55, hp: 4400, dmg: 195, cost: 680, armor: 10 },
    ],
  });

  addFamily({
    family: 'eclipse_overlord', relicOnly: true, atk: 'psychic', def: 'dragon', school: 'psychic',
    row: 'back', roleTag: '秘境至高神', skillId: 'astral_rift',
    skillName: '终末星陨',
    skillDesc: '【魂匣4%至高大奖】不占神兽位！超远虚空射线+引力黑洞+星陨轰炸统治战场！',
    range: 530, cd: 1.0, armor: 9, speed: 320, traits: ['aoe', 'crit', 'pierce', 'aura_def'],
    stages: [
      { name: '星界魔神', en: 'EclipseOverlord', sprite: 'eclipse_overlord', lvl: 45, hp: 4200, dmg: 315, cost: 1800, catchCost: 1800 },
      { name: '太初星神', en: 'PrimeEclipse',    sprite: 'eclipse_overlord', lvl: 90, hp: 10500,dmg: 720, cost: 2400, armor: 15 },
    ],
  });

  return { units, wildPools, legendaries, semiLegendaries, relicExclusives };
}

const BUILT = buildRoster();

export const UNITS = BUILT.units;
export const WILD_POOLS = BUILT.wildPools;
export const LEGENDARIES = BUILT.legendaries;
export const SEMI_LEGENDARIES = BUILT.semiLegendaries;
export const RELIC_EXCLUSIVES = BUILT.relicExclusives;

// 7 Rotating Trade Plaza Slots (3 curated tactical fusion/jump recipes per slot = 21 recipes!)
export const TRADE_SLOTS = [
  [
    { give: 'MagCoil',      giveZh: '磁暴魔偶', getId: 'mag_coil_2' },
    { give: 'FrostGolem',   giveZh: '寒霜晶卫', getId: 'frost_golem_2' },
    { give: 'EmberHound',   giveZh: '炎牙魔犬', getId: 'ember_hound_2' },
  ],
  [
    { give: 'VoltOrb',      giveZh: '雷核爆球', getId: 'plasma_mine_1' },
    { give: 'ThornEnt',     giveZh: '荆棘树卫', getId: 'thorn_ent_2' },
    { give: 'VoidWraith',   giveZh: '幽冥影鬼', getId: 'void_wraith_2' },
  ],
  [
    { give: 'SparkLynx',    giveZh: '迅雷影豹', getId: 'shadow_blade_2' },
    { give: 'GlacierCub',   giveZh: '冰刺幼兽', getId: 'glacial_wolf_1' },
    { give: 'CinderFox',    giveZh: '赤焰灵狐', getId: 'flame_phoenix_1' },
  ],
  [
    { give: 'TideCrab',     giveZh: '沧澜钳魔', getId: 'steel_behemoth_2' },
    { give: 'VenomSerpent', giveZh: '毒牙幼蛇', getId: 'corrosive_maw_1' },
    { give: 'RockGolem',    giveZh: '碎岩傀儡', getId: 'iron_titan_2' },
  ],
  [
    { give: 'StormTotem',   giveZh: '雷鸣图腾', getId: 'storm_totem_2' },
    { give: 'BloomSpirit',  giveZh: '灵花祭司', getId: 'aurora_serpent_1' },
    { give: 'MindEye',      giveZh: '魔瞳魔偶', getId: 'mind_eye_2' },
  ],
  [
    { give: 'ArcCore',      giveZh: '弧光磁核', getId: 'mag_coil_3' },
    { give: 'GlacierGuard', giveZh: '极冰魔像', getId: 'frost_golem_3' },
    { give: 'HellWolf',     giveZh: '炼狱火狼', getId: 'ember_hound_3' },
  ],
  [
    { give: 'SkyHawk',      giveZh: '苍穹猎鹰', getId: 'thunder_drake_1' },
    { give: 'FistMonk',     giveZh: '斗气武徒', getId: 'steel_serpent_1' },
    { give: 'AstralMage',   giveZh: '星界学徒', getId: 'astral_dragon_1' },
  ],
];

// Progressive Survival Wave Bosses (30 curated waves)
export const SURVIVAL_WAVES = [
  'ember_hound_1', 'glacier_drake_1', 'mag_coil_1', 'thorn_ent_1', 'void_wraith_1',
  'fist_monk_1', 'sky_hawk_1', 'volt_orb_1', 'tide_crab_1', 'cinder_fox_1',
  'venom_hydra_2', 'frost_golem_2', 'mag_coil_2', 'ember_hound_2', 'astral_mage_2',
  'iron_titan_2', 'war_bear_2', 'spark_lynx_2', 'abyss_siren_2', 'magma_brute_2',
  'thunder_drake_1', 'glacial_wolf_1', 'flame_phoenix_1', 'astral_dragon_1', 'steel_serpent_1',
  'mag_coil_3', 'frost_golem_3', 'ember_hound_3', 'frost_phoenix_1', 'eclipse_overlord_1',
];

// Export compact family list for the in-game Creature Codex / Formation Guide!
export const CODEX_FAMILIES = Object.values(UNITS).filter(u => u.stage === 1);
