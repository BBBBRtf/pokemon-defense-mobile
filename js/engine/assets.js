// 100% Original Dark-Fantasy Asset Loader (3 Painted Sunken Ruins Backdrops + 61 Original 3D Sprites)

export const SPRITE_KEYS = [
  // Fire & Titan/Rock (16)
  'ember_drake', 'inferno_wyrm', 'forge_knight', 'cinder_fox',
  'inferno_lion', 'magma_brute', 'ember_hound', 'quake_colossus',
  'flame_phoenix', 'steel_behemoth', 'iron_titan', 'fist_monk',
  'fang_wolf', 'sand_wyrm', 'steel_serpent', 'obsidian_god',
  // Ice, Water & Beasts (16)
  'tide_turtle', 'tidal_warden', 'abyss_siren', 'tide_crab',
  'permafrost_fortress', 'leviathan_serpent', 'glacier_drake', 'frost_golem',
  'aurora_serpent', 'frost_phoenix', 'abyss_orca', 'glacial_wolf',
  'war_bear', 'sky_hawk', 'stone_wyvern', 'chrono_dragon',
  // Lightning, Forest & Dragons (16)
  'thorn_ent', 'ancient_treant', 'blade_mantis', 'venom_hydra',
  'corrosive_maw', 'venom_scorpion', 'spark_lynx', 'mag_coil',
  'volt_orb', 'volt_wolf', 'arc_overlord', 'storm_roc',
  'storm_totem', 'thunder_drake', 'emerald_wyrm', 'bloom_spirit',
  // Void, Poison & Original Relics (13)
  'void_wraith', 'astral_mage', 'shadow_blade', 'void_sovereign',
  'astral_dragon', 'eclipse_overlord', 'plasma_mine', 'ash_imp',
  'soul_orb', 'verdant_lord', 'relic_seal',
];

export function getSpriteKeyForUnit(unitDef) {
  if (!unitDef) return 'iron_titan';
  if (unitDef.sprite && SPRITE_KEYS.includes(unitDef.sprite)) return unitDef.sprite;
  const fallback = {
    fire: 'ember_hound', water: 'frost_golem', grass: 'thorn_ent',
    lightning: 'mag_coil', psychic: 'void_wraith', fighter: 'iron_titan',
    normal: 'war_bear', dragon: 'chrono_dragon',
  };
  return fallback[unitDef.def] || fallback[unitDef.atk] || 'iron_titan';
}

export function getSpriteUrlForUnit(unitDef) {
  return `assets/sprites/${getSpriteKeyForUnit(unitDef)}.png`;
}

class AssetStore {
  constructor() {
    this.bg = {};
    this.biomes = {};
    this.sprites = {};
    this.loaded = 0;
    this.total = 0;
  }

  preload() {
    const bgMap = {
      plaza: 'assets/bg/bg_plaza.jpg',
      plaza_west: 'assets/bg/plaza_west.jpg',
      plaza_east: 'assets/bg/plaza_east.jpg',
      lobby: 'assets/bg/bg_lobby.jpg',
    };
    const biomeCount = 10;
    this.total = Object.keys(bgMap).length + biomeCount + SPRITE_KEYS.length;

    for (const [k, url] of Object.entries(bgMap)) {
      const img = new Image();
      img.onload = () => { this.loaded++; };
      img.src = url;
      this.bg[k] = img;
    }

    for (let i = 0; i < biomeCount; i++) {
      const img = new Image();
      img.onload = () => { this.loaded++; };
      img.src = `assets/bg/biomes/biome_${i}.jpg`;
      this.biomes[i] = img;
    }

    for (const key of SPRITE_KEYS) {
      const img = new Image();
      img.onload = () => { this.loaded++; };
      img.src = `assets/sprites/${key}.png`;
      this.sprites[key] = img;
    }
  }

  getBg(key) {
    const img = this.bg[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  getBiomeBg(idx) {
    const img = this.biomes[idx % 10];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  getSprite(key) {
    const img = this.sprites[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }
}

export const assets = new AssetStore();
