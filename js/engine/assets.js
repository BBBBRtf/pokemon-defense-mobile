// Asset Loader & 552-Unit -> 64 Dark-Fantasy 3D Sprite Mapper

const SPRITE_KEYS = [
  // Sheet 1 (Fire, Rock, Fighter, Steel)
  'charmander','charizard','rapidash','ninetales','arcanine','magmortar','houndoom','groudon',
  'moltres','heatran','golem','machamp','lucario','garchomp','steelix','regirock',
  // Sheet 2 (Water, Ice, Normal, Dragon)
  'squirtle','blastoise','golduck','kingler','cloyster','gyarados','walrein','starmie',
  'milotic','articuno','kyogre','suicune','snorlax','staraptor','aerodactyl','dialga',
  // Sheet 3 (Grass, Electric, Bug, Sky)
  'bulbasaur','venusaur','scyther','arbok','victreebel','armaldo','raichu','magnezone',
  'electrode','jolteon','ampharos','zapdos','raikou','dragonite','rayquaza','celebi',
  // Sheet 4 (Psychic, Ghost, Dark, Legendaries & Props)
  'gengar','dusknoir','alakazam','gardevoir','metagross','darkrai','giratina','lugia',
  'mewtwo','umbreon','weezing','rotom','harvester','pokeball','masterball','arceus',
];

// Direct species-name -> sprite key dictionary covering EVERY family in PokemonDefense Final.w3x
const SPECIES_TO_SPRITE = {
  // Fire
  charmander: 'charmander', charmeleon: 'charmander', charizard: 'charizard',
  ponyta: 'rapidash', rapidash: 'rapidash',
  vulpix: 'ninetales', ninetales: 'ninetales',
  growlithe: 'arcanine', arcanine: 'arcanine',
  magby: 'magmortar', magmar: 'magmortar', magmortar: 'magmortar',
  slugma: 'magmortar', magcargo: 'heatran', numel: 'heatran', camerupt: 'heatran',
  flareon: 'houndoom', houndoom: 'houndoom',
  entei: 'arcanine', groudon: 'groudon', moltres: 'moltres', heatran: 'heatran',
  bagon: 'charmander', shelgon: 'charizard', salamence: 'charizard',
  arceus: 'arceus',
  // Water
  squirtle: 'squirtle', wartortle: 'squirtle', blastoise: 'blastoise',
  psyduck: 'golduck', golduck: 'golduck', poliwag: 'golduck', poliwhirl: 'golduck', poliwrath: 'golduck', politoed: 'golduck',
  krabby: 'kingler', kingler: 'kingler', corphish: 'kingler', crawdaunt: 'kingler',
  shellder: 'cloyster', cloyster: 'cloyster',
  magikarp: 'gyarados', gyarados: 'gyarados', finneon: 'milotic', lumineon: 'milotic',
  spheal: 'walrein', sealeo: 'walrein', walrein: 'walrein', seel: 'walrein', dewgong: 'milotic',
  staryu: 'starmie', starmie: 'starmie',
  vaporeon: 'suicune', suicune: 'suicune',
  milotic: 'milotic', kingdra: 'milotic', articuno: 'articuno', kyogre: 'kyogre',
  // Grass & Bug & Poison
  bulbasaur: 'bulbasaur', ivysaur: 'bulbasaur', venusaur: 'venusaur',
  caterpie: 'arbok', metapod: 'armaldo', butterfree: 'celebi',
  weedle: 'arbok', kakuna: 'armaldo', beedrill: 'scyther',
  paras: 'armaldo', parasect: 'armaldo',
  ekans: 'arbok', arbok: 'arbok',
  zubat: 'staraptor', golbat: 'staraptor', crobat: 'staraptor',
  skorupi: 'armaldo', drapion: 'armaldo',
  anorith: 'armaldo', armaldo: 'armaldo', cradily: 'victreebel',
  bellsprout: 'victreebel', weepinbell: 'victreebel', weepingbell: 'victreebel', victreebel: 'victreebel', carnivine: 'victreebel',
  leafeon: 'bulbasaur', scyther: 'scyther', scizor: 'scyther', herascross: 'scyther', heracross: 'scyther',
  celebi: 'celebi', jirachi: 'celebi',
  // Electric & Dragon
  pichu: 'raichu', pikachu: 'raichu', raichu: 'raichu', pachirisu: 'raichu',
  magnemite: 'magnezone', magneton: 'magnezone', magnezone: 'magnezone',
  voltorb: 'electrode', electrode: 'electrode',
  mareep: 'ampharos', flaaffy: 'ampharos', ampharos: 'ampharos',
  elekid: 'ampharos', electabuzz: 'ampharos', electivire: 'ampharos',
  electrike: 'jolteon', manectric: 'jolteon', jolteon: 'jolteon',
  dratini: 'dragonite', dragonair: 'dragonite', dragonite: 'dragonite',
  raikou: 'raikou', zapdos: 'zapdos', lanturn: 'milotic', palkia: 'dialga', rotom: 'rotom',
  // Normal
  rattata: 'umbreon', raticate: 'umbreon', meowth: 'ninetales', persian: 'ninetales',
  whismur: 'snorlax', loudred: 'snorlax', exploud: 'snorlax',
  happiny: 'snorlax', chansey: 'snorlax', blissey: 'snorlax',
  munchlax: 'snorlax', snorlax: 'snorlax',
  pidgey: 'staraptor', pidgeotto: 'staraptor', pidgeot: 'staraptor',
  spearow: 'staraptor', fearow: 'staraptor', staraptor: 'staraptor',
  eevee: 'ninetales', stantler: 'arceus', dunsparce: 'arbok', ditto: 'weezing',
  aerodactyl: 'aerodactyl', rayquaza: 'rayquaza', dialga: 'dialga',
  // Psychic & Ghost
  gastly: 'gengar', haunter: 'gengar', gengar: 'gengar',
  misdreavus: 'dusknoir', mismagius: 'dusknoir', shuppet: 'dusknoir', banette: 'dusknoir', dusknoir: 'dusknoir',
  abra: 'alakazam', kadabra: 'alakazam', alakazam: 'alakazam',
  ralts: 'gardevoir', kirlia: 'gardevoir', gardevoir: 'gardevoir', gallade: 'gardevoir',
  meditite: 'gardevoir', medicham: 'gardevoir', spoink: 'alakazam', grumpig: 'alakazam',
  baltoy: 'metagross', claydol: 'metagross', metagross: 'metagross',
  umbreon: 'umbreon', absol: 'umbreon',
  giratina: 'giratina', darkrai: 'darkrai', lugia: 'lugia', mewtwo: 'mewtwo',
  koffing: 'weezing', weezing: 'weezing',
  // Fighter & Rock
  tyrogue: 'machamp', hitmonlee: 'machamp', hitmonchan: 'machamp', hitmontop: 'machamp',
  machop: 'machamp', machoke: 'machamp', machamp: 'machamp',
  mankey: 'machamp', primeape: 'machamp', makuhita: 'machamp', hariyama: 'machamp',
  sandshrew: 'golem', sandslash: 'garchomp',
  geodude: 'golem', graveler: 'golem', golem: 'golem',
  riolu: 'lucario', lucario: 'lucario',
  gible: 'garchomp', gabite: 'garchomp', garchomp: 'garchomp',
  kabuto: 'armaldo', kabutops: 'scyther',
  onix: 'steelix', steelix: 'steelix', marowak: 'lucario', flygon: 'dragonite',
  regirock: 'regirock', regigigas: 'regirock',
};

export function getSpriteKeyForUnit(unitDef) {
  if (!unitDef) return 'golem';
  const cleanEn = (unitDef.en || '').toLowerCase().replace(/[^a-z]/g, '');
  if (SPECIES_TO_SPRITE[cleanEn]) return SPECIES_TO_SPRITE[cleanEn];
  // Fallback by element
  const fallback = {
    fire: 'charizard', water: 'blastoise', grass: 'venusaur',
    lightning: 'zapdos', psychic: 'gengar', fighter: 'machamp',
    normal: 'snorlax', dragon: 'rayquaza',
  };
  return fallback[unitDef.def] || fallback[unitDef.atk] || 'golem';
}

export function getSpriteUrlForUnit(unitDef) {
  return `assets/sprites/${getSpriteKeyForUnit(unitDef)}.png`;
}

class AssetStore {
  constructor() {
    this.bg = {};
    this.sprites = {};
    this.loaded = 0;
    this.total = 0;
  }

  preload() {
    const bgMap = {
      lane: 'assets/bg/bg_lane.jpg',
      plaza: 'assets/bg/bg_plaza.jpg',
      lobby: 'assets/bg/bg_lobby.jpg',
    };
    this.total = Object.keys(bgMap).length + SPRITE_KEYS.length;

    for (const [k, url] of Object.entries(bgMap)) {
      const img = new Image();
      img.onload = () => { this.loaded++; };
      img.src = url;
      this.bg[k] = img;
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

  getSprite(key) {
    const img = this.sprites[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }
}

export const assets = new AssetStore();
