// Unified Seamless Full-World Map Layout (10 Distinct-Biome Player Arenas + Central Relic Plaza)
// Single source of truth shared by simulation, renderer, camera & hit-testing (zero DOM dependencies).

export const LANE_W = 600;
export const LANE_H = 800;

// Local coordinate zones inside each 600x800 player arena (aligned to biome_0..9.jpg!)
export const ZONES = {
  wallLeft: 66,
  wallRight: 534,
  wildTop: 84,
  wildBottom: 300,
  fenceY: 344,
  battleTop: 388,
  battleBottom: 726,
  battleLeft: 68,
  battleRight: 532,
  enemySpawnTop: 648,
  enemySpawnBottom: 710,
  totems: [
    { x: 192, y: 344 },
    { x: 408, y: 344 },
  ],
  rowBack:  { y1: 404, y2: 460 },
  rowMid:   { y1: 470, y2: 530 },
  rowFront: { y1: 540, y2: 604 },
};

// 10 Unique Player Biome Scenes (Top Row: P0..P4, Bottom Row: P5..P9)
export const PLAYER_BIOMES = [
  { idx: 0, key: 'biome_0', name: '熔岩黑曜域', accent: '#ff5c38', glow: 'rgba(255,92,56,0.28)',   floorTint: '#2b120c' },
  { idx: 1, key: 'biome_1', name: '极地冰川殿', accent: '#4ea8de', glow: 'rgba(78,168,222,0.28)',  floorTint: '#102536' },
  { idx: 2, key: 'biome_2', name: '幽翠古林遗', accent: '#2ec4b6', glow: 'rgba(46,196,182,0.28)',  floorTint: '#102a22' },
  { idx: 3, key: 'biome_3', name: '虚空星渊坛', accent: '#a855f7', glow: 'rgba(168,85,247,0.28)',  floorTint: '#201033' },
  { idx: 4, key: 'biome_4', name: '黄金沙漠庙', accent: '#f4c430', glow: 'rgba(244,196,48,0.28)',  floorTint: '#32250e' },
  { idx: 5, key: 'biome_5', name: '绯枫秋壑寨', accent: '#f77f00', glow: 'rgba(247,127,0,0.28)',   floorTint: '#30190c' },
  { idx: 6, key: 'biome_6', name: '腐毒沼泽窟', accent: '#52b788', glow: 'rgba(82,183,136,0.28)',  floorTint: '#122815' },
  { idx: 7, key: 'biome_7', name: '樱岚晶窟境', accent: '#ff70a6', glow: 'rgba(255,112,166,0.28)', floorTint: '#2d1326' },
  { idx: 8, key: 'biome_8', name: '钢铁雷霆堡', accent: '#94a3b8', glow: 'rgba(148,163,184,0.28)', floorTint: '#18212c' },
  { idx: 9, key: 'biome_9', name: '沧溟珊瑚宫', accent: '#22d3ee', glow: 'rgba(34,211,238,0.28)',  floorTint: '#0c2630' },
];

// Full Seamless World Geometry:
//   Top Row (P0..P4):      y = 64 .. 864
//   Middle Central Plaza:  y = 900 .. 1580 (spans full width 64..3192; core bg_plaza.jpg centered at x = 940..2316)
//   Bottom Row (P5..P9):   y = 1616 .. 2416
const PAD_X = 64;
const PAD_Y = 64;
const GAP_X = 32;
const GAP_Y = 36;
const PLAZA_H = 680;

export const WORLD_W = PAD_X * 2 + 5 * LANE_W + 4 * GAP_X; // 3256
export const WORLD_H = PAD_Y * 2 + 2 * LANE_H + PLAZA_H + 2 * GAP_Y; // 2480

export const LANE_RECTS = Array.from({ length: 10 }, (_, idx) => {
  const row = idx < 5 ? 0 : 1;
  const col = idx % 5;
  const x = PAD_X + col * (LANE_W + GAP_X);
  const y = row === 0 ? PAD_Y : (PAD_Y + LANE_H + GAP_Y + PLAZA_H + GAP_Y);
  return {
    idx,
    row,
    col,
    x,
    y,
    w: LANE_W,
    h: LANE_H,
    cx: x + LANE_W * 0.5,
    cy: y + LANE_H * 0.5,
  };
});

// Full horizontal Central Plaza strip connecting all 10 players
export const PLAZA_STRIP_RECT = {
  x: PAD_X,
  y: PAD_Y + LANE_H + GAP_Y,
  w: WORLD_W - PAD_X * 2, // 3128
  h: PLAZA_H,             // 680
};

// Core painted Central Plaza art (bg_plaza.jpg native ~16:9 aspect -> 1280x680 centered cleanly!)
export const PLAZA_CORE_RECT = {
  x: Math.round((WORLD_W - 1280) * 0.5), // 988
  y: PLAZA_STRIP_RECT.y,                 // 900
  w: 1280,
  h: PLAZA_H,                            // 680
};

// Local coordinates inside PLAZA_CORE_RECT (1280 x 680) aligned with bg_plaza.jpg:
export const PLAZA_HEX_LOCAL = {
  x: 433,
  y: Math.round(362 * (PLAZA_H / 720)), // 342
};

// World coordinates of the Central Hexagram Boss Summoning Circle
export const PLAZA_HEX_WORLD = {
  x: PLAZA_CORE_RECT.x + PLAZA_HEX_LOCAL.x, // 1421
  y: PLAZA_CORE_RECT.y + PLAZA_HEX_LOCAL.y, // 1242
};

// 7 Rotating MEGA Pedestals on the right painted stone pavilion of bg_plaza.jpg (world coordinates!)
const PLAZA_PEDESTALS_LOCAL = [
  { x: 960,  y: Math.round(234 * (PLAZA_H / 720)) }, // #1 Normal
  { x: 1126, y: Math.round(234 * (PLAZA_H / 720)) }, // #2 Lightning
  { x: 960,  y: Math.round(350 * (PLAZA_H / 720)) }, // #3 Water
  { x: 1126, y: Math.round(350 * (PLAZA_H / 720)) }, // #4 Fire
  { x: 960,  y: Math.round(466 * (PLAZA_H / 720)) }, // #5 Grass
  { x: 1126, y: Math.round(466 * (PLAZA_H / 720)) }, // #6 Psychic
  { x: 1094, y: Math.round(582 * (PLAZA_H / 720)) }, // #7 Fighter
];

export const PLAZA_PEDESTALS_WORLD = PLAZA_PEDESTALS_LOCAL.map((pt, slotIdx) => ({
  slotIdx,
  x: PLAZA_CORE_RECT.x + pt.x,
  y: PLAZA_CORE_RECT.y + pt.y,
}));

// Convert a zone-local coordinate ('lane_0'..'lane_9' or 'plaza') to unified world coordinates
export function zoneLocalToWorld(zone, lx, ly) {
  if (zone === 'plaza') {
    return { x: PLAZA_STRIP_RECT.x + lx, y: PLAZA_STRIP_RECT.y + ly };
  }
  const idx = typeof zone === 'number' ? zone : parseInt(String(zone).replace('lane_', ''), 10);
  const r = LANE_RECTS[idx] || LANE_RECTS[0];
  return { x: r.x + lx, y: r.y + ly };
}

// Identify which player lane (0..9) or 'plaza' contains a unified world point (wx, wy)
export function worldPointToZone(wx, wy) {
  for (const r of LANE_RECTS) {
    if (wx >= r.x && wx <= r.x + r.w && wy >= r.y && wy <= r.y + r.h) {
      return { zone: `lane_${r.idx}`, laneIdx: r.idx, lx: wx - r.x, ly: wy - r.y };
    }
  }
  if (
    wx >= PLAZA_STRIP_RECT.x && wx <= PLAZA_STRIP_RECT.x + PLAZA_STRIP_RECT.w &&
    wy >= PLAZA_STRIP_RECT.y && wy <= PLAZA_STRIP_RECT.y + PLAZA_STRIP_RECT.h
  ) {
    return { zone: 'plaza', laneIdx: -1, lx: wx - PLAZA_STRIP_RECT.x, ly: wy - PLAZA_STRIP_RECT.y };
  }
  return { zone: 'void', laneIdx: -1, lx: 0, ly: 0 };
}
