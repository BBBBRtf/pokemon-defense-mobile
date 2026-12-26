// High-impact 9-school Dark-Fantasy Elemental Combat VFX Renderer (60 FPS mobile-optimized)
// Schools: fire, ice, water, lightning, grass, poison, psychic, fighter, dragon, normal

import { assets } from './assets.js';

const ICE_SPECIES = /articuno|walrein|sealeo|spheal|cloyster|shellder|dewgong|seel|lapras|glaceon|abomasnow|weavile|regice|froslass|suicune/i;
const POISON_SPECIES = /arbok|ekans|koffing|weezing|gengar|haunter|gastly|zubat|golbat|crobat|skorupi|drapion|victreebel|bellsprout|weepinbell|weepingbell|venusaur|bulbasaur|ivysaur|beedrill|weedle/i;
const PURE_POISON = /koffing|weezing|skorupi|drapion|arbok|ekans/i;

export function resolveVisualSchool(unitDef) {
  if (!unitDef) return 'normal';
  const en = unitDef.en || '';
  if (ICE_SPECIES.test(en) || (unitDef.atk === 'water' && unitDef.traits?.includes('slow'))) return 'ice';
  if (PURE_POISON.test(en) || (POISON_SPECIES.test(en) && unitDef.atk === 'grass')) return 'poison';
  if (unitDef.def === 'dragon' || /charizard|dragonite|salamence|rayquaza|dialga|palkia|giratina|garchomp|flygon|kingdra|lugia/i.test(en)) {
    if (unitDef.atk === 'fire' && /charizard/i.test(en)) return 'fire';
    if (unitDef.atk === 'psychic' && /giratina/i.test(en)) return 'psychic';
    if (unitDef.atk === 'water' && /kingdra/i.test(en)) return 'water';
    if (unitDef.def === 'dragon' || /dragonite|salamence|rayquaza|dialga|palkia|garchomp|flygon/i.test(en)) return 'dragon';
  }
  return unitDef.atk || 'normal';
}

export const SCHOOL_STYLE = {
  fire:      { main: '#ff6b2b', hi: '#ffe066', dark: '#8c1d0b', ultName: '🔥 烈焰风暴' },
  ice:       { main: '#6ce5ff', hi: '#e8fbff', dark: '#1a658f', ultName: '❄️ 绝对零度' },
  water:     { main: '#3399ff', hi: '#c2ecff', dark: '#0e3c78', ultName: '💧 极光水炮' },
  lightning: { main: '#ffe14d', hi: '#ffffff', dark: '#8a6200', ultName: '⚡ 九天落雷' },
  grass:     { main: '#4ad66d', hi: '#d8ffd0', dark: '#165928', ultName: '🌿 飞叶风暴' },
  poison:    { main: '#a855f7', hi: '#e9d5ff', dark: '#3b0764', ultName: '☠ 剧毒新星' },
  psychic:   { main: '#c066ff', hi: '#f5d0ff', dark: '#420c6e', ultName: '👁 暗影星爆' },
  fighter:   { main: '#f59e0b', hi: '#fef3c7', dark: '#78350f', ultName: '✊ 裂地崩拳' },
  dragon:    { main: '#ff9500', hi: '#fff1b8', dark: '#7a1c1c', ultName: '🐉 龙息吐息' },
  normal:    { main: '#e2e8f0', hi: '#ffffff', dark: '#475569', ultName: '✦ 音速连斩' },
};

// Spawn particles with a clean per-lane cap so 25v25 clashes stay silky 60 FPS on iPhone!
export function pushVfx(player, fx) {
  if (player.vfx.length >= 145) {
    // Drop oldest non-critical spark/decal
    const idx = player.vfx.findIndex(v => v.kind === 'spark' || v.kind === 'scorch' || v.kind === 'ice_shard');
    if (idx >= 0) player.vfx.splice(idx, 1);
    else player.vfx.shift();
  }
  player.vfx.push(fx);
}

export function spawnElementalImpact(player, x, y, school, power = 1.0) {
  const st = SCHOOL_STYLE[school] || SCHOOL_STYLE.normal;

  if (school === 'fire') {
    // Blazing fire burst + lingering ground scorch + rising fiery embers!
    pushVfx(player, { kind: 'scorch', x, y: y + 8, r: 22 * power, color: '#ff551a', life: 1.5, maxLife: 1.5 });
    pushVfx(player, { kind: 'fire_burst', x, y, r: 34 * power, life: 0.34, maxLife: 0.34 });
    const n = Math.min(10, Math.round(5 * power));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 80 * power;
      pushVfx(player, {
        kind: 'flame_puff',
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * spd * 0.6,
        vy: -45 - Math.random() * 75,
        r: 4 + Math.random() * 5 * power,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  } else if (school === 'ice') {
    // Frost ground patch + radiating jagged ice spikes + crystalline snowflake shards!
    pushVfx(player, { kind: 'frost_patch', x, y: y + 8, r: 28 * power, life: 1.8, maxLife: 1.8 });
    pushVfx(player, { kind: 'ice_spikes', x, y: y + 6, r: 28 * power, spikes: power > 1.2 ? 7 : 5, life: 0.55, maxLife: 0.55 });
    const n = Math.min(10, Math.round(5 * power));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 95 * power;
      pushVfx(player, {
        kind: 'ice_shard',
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        rot: Math.random() * Math.PI,
        r: 4 + Math.random() * 4 * power,
        life: 0.36 + Math.random() * 0.2,
        maxLife: 0.56,
      });
    }
  } else if (school === 'water') {
    // Concentric aqua splash rings + flying droplets!
    pushVfx(player, { kind: 'ring', x, y: y + 4, r: 34 * power, color: '#4cc9ff', life: 0.36, maxLife: 0.36, lineWidth: 3 });
    pushVfx(player, { kind: 'ring', x, y: y + 4, r: 20 * power, color: '#d6f4ff', life: 0.24, maxLife: 0.24, lineWidth: 2 });
    const n = Math.min(9, Math.round(5 * power));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 85 * power;
      pushVfx(player, {
        kind: 'spark', x, y,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 45,
        color: i % 2 === 0 ? '#6ce5ff' : '#d6f4ff',
        r: 2.5 + Math.random() * 2.5,
        life: 0.32 + Math.random() * 0.16, maxLife: 0.48,
      });
    }
  } else if (school === 'lightning') {
    // Electric shock ring + crackling micro-arcs!
    pushVfx(player, { kind: 'ring', x, y, r: 32 * power, color: '#ffe14d', life: 0.26, maxLife: 0.26, lineWidth: 2.8 });
    for (let i = 0; i < 4; i++) {
      const ang = Math.random() * Math.PI * 2;
      const len = 18 + Math.random() * 22 * power;
      pushVfx(player, {
        kind: 'lightning',
        x, y, x2: x + Math.cos(ang) * len, y2: y + Math.sin(ang) * len,
        color: '#ffe14d', life: 0.18, maxLife: 0.18,
      });
    }
  } else if (school === 'grass') {
    // Swirling razor leaves + emerald flash
    pushVfx(player, { kind: 'ring', x, y, r: 30 * power, color: '#4ad66d', life: 0.3, maxLife: 0.3, lineWidth: 2.5 });
    for (let i = 0; i < Math.round(5 * power); i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 75;
      pushVfx(player, {
        kind: 'leaf', x, y,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 20,
        rot: ang, r: 5 + Math.random() * 3,
        life: 0.38, maxLife: 0.38,
      });
    }
  } else if (school === 'poison') {
    // Billowing toxic purple-green cloud!
    pushVfx(player, { kind: 'poison_cloud', x, y, r: 34 * power, life: 0.65, maxLife: 0.65 });
  } else if (school === 'psychic') {
    // Warping amethyst double-ring nova + shadow sparks
    pushVfx(player, { kind: 'psychic_nova', x, y, r: 40 * power, life: 0.38, maxLife: 0.38 });
  } else if (school === 'fighter') {
    // Ground fissure cracks + golden shockwave + rock chips!
    pushVfx(player, { kind: 'ground_crack', x, y: y + 8, r: 32 * power, seed: Math.random() * 10, life: 1.4, maxLife: 1.4 });
    pushVfx(player, { kind: 'ring', x, y, r: 38 * power, color: '#fbbf24', life: 0.28, maxLife: 0.28, lineWidth: 3.5 });
    for (let i = 0; i < 6; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 50 + Math.random() * 85;
      pushVfx(player, {
        kind: 'spark', x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 50,
        color: i % 2 === 0 ? '#d99b52' : '#78716c', r: 3 + Math.random() * 2, life: 0.35, maxLife: 0.35,
      });
    }
  } else if (school === 'dragon') {
    // Draconic crimson-gold energy burst + shockwave!
    pushVfx(player, { kind: 'fire_burst', x, y, r: 44 * power, life: 0.38, maxLife: 0.38 });
    pushVfx(player, { kind: 'ring', x, y, r: 52 * power, color: '#ffae2b', life: 0.36, maxLife: 0.36, lineWidth: 3.5 });
  } else {
    pushVfx(player, { kind: 'ring', x, y, r: 26 * power, color: st.main, life: 0.22, maxLife: 0.22, lineWidth: 2 });
  }
}

// Step VFX physics each tick
export function stepVfxList(vfxList, dt) {
  for (let i = vfxList.length - 1; i >= 0; i--) {
    const fx = vfxList[i];
    fx.life -= dt;
    if (fx.kind === 'spark' || fx.kind === 'ice_shard') {
      fx.x += fx.vx * dt;
      fx.y += fx.vy * dt;
      fx.vy += 190 * dt;
      if (fx.rot !== undefined) fx.rot += 9 * dt;
    } else if (fx.kind === 'flame_puff') {
      fx.x += fx.vx * dt;
      fx.y += fx.vy * dt;
      fx.vx *= 0.96;
    } else if (fx.kind === 'leaf') {
      fx.x += fx.vx * dt;
      fx.y += fx.vy * dt;
      fx.rot += 11 * dt;
    }
    if (fx.life <= 0) vfxList.splice(i, 1);
  }
}

// Draw ground-layer decals FIRST (under creatures: scorch marks, frost patches, ground cracks!)
export function drawGroundDecals(ctx, vfxList) {
  for (const fx of vfxList) {
    if (fx.kind !== 'scorch' && fx.kind !== 'frost_patch' && fx.kind !== 'ground_crack') continue;
    const alpha = Math.min(1, fx.life / Math.max(0.4, fx.maxLife * 0.45));
    ctx.save();
    ctx.globalAlpha = alpha * 0.72;
    if (fx.kind === 'scorch') {
      const g = ctx.createRadialGradient(fx.x, fx.y, 2, fx.x, fx.y, fx.r);
      g.addColorStop(0, 'rgba(255, 110, 28, 0.75)');
      g.addColorStop(0.45, 'rgba(70, 20, 8, 0.65)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(fx.x, fx.y, fx.r, fx.r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'frost_patch') {
      const g = ctx.createRadialGradient(fx.x, fx.y, 2, fx.x, fx.y, fx.r);
      g.addColorStop(0, 'rgba(180, 245, 255, 0.75)');
      g.addColorStop(0.55, 'rgba(56, 189, 248, 0.45)');
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(fx.x, fx.y, fx.r, fx.r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(224, 247, 255, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(fx.x, fx.y, fx.r * 0.72, fx.r * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'ground_crack') {
      ctx.strokeStyle = 'rgba(18, 12, 8, 0.85)';
      ctx.lineWidth = 2.2;
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + (fx.seed || 0);
        const len = fx.r * (0.65 + ((k * 37) % 10) * 0.04);
        ctx.beginPath();
        ctx.moveTo(fx.x, fx.y);
        ctx.lineTo(fx.x + Math.cos(ang + 0.12) * len * 0.5, fx.y + Math.sin(ang + 0.12) * len * 0.28);
        ctx.lineTo(fx.x + Math.cos(ang) * len, fx.y + Math.sin(ang) * len * 0.55);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

// Draw elemental projectiles with distinct visual shapes (fireball, ice spear, hydro sphere, leaf blade, shadow orb!)
export function drawProjectiles(ctx, projectiles, time) {
  for (const p of projectiles) {
    const ang = Math.atan2(p.vy, p.vx);
    const school = p.school || 'normal';
    const r = p.radius || 5;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);

    if (school === 'fire' || school === 'dragon') {
      // Blazing teardrop fireball with incandescent core
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 1, -r * 1.4, 0, r * 3.2);
      g.addColorStop(0, '#fff7cc');
      g.addColorStop(0.3, '#ff8811');
      g.addColorStop(0.7, 'rgba(230, 42, 16, 0.65)');
      g.addColorStop(1, 'rgba(230, 42, 16, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(r * 1.6, 0);
      ctx.quadraticCurveTo(0, -r * 1.3, -r * 3.8, 0);
      ctx.quadraticCurveTo(0, r * 1.3, r * 1.6, 0);
      ctx.fill();
    } else if (school === 'ice') {
      // Razor crystalline ice spear with shimmering tail!
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#a5f3fc';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(r * 2.4, 0);
      ctx.lineTo(-r * 0.4, -r * 0.85);
      ctx.lineTo(-r * 2.6, 0);
      ctx.lineTo(-r * 0.4, r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (school === 'grass') {
      // Spinning emerald razor leaf!
      ctx.rotate(time * 16);
      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = '#dcfce7';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.7, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (school === 'psychic' || school === 'poison') {
      // Pulsing amethyst shadow-orb with swirling ring
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.1);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.4, school === 'poison' ? '#a855f7' : '#d946ef');
      g.addColorStop(1, 'rgba(90, 20, 150, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Water / Fighter / Normal glowing bolt
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = r * 1.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(-r * 2.8, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Draw foreground spell VFX (above creatures!)
export function drawForegroundVfx(ctx, vfxList) {
  for (const fx of vfxList) {
    if (fx.kind === 'scorch' || fx.kind === 'frost_patch' || fx.kind === 'ground_crack') continue;
    const t = 1 - fx.life / fx.maxLife;
    ctx.save();

    if (fx.kind === 'orb_throw') {
      const cx = fx.x + (fx.x2 - fx.x) * t;
      const cy = fx.y + (fx.y2 - fx.y) * t - Math.sin(t * Math.PI) * 58;
      const orbImg = assets.getSprite('pokeball');
      ctx.translate(cx, cy);
      ctx.rotate(t * Math.PI * 3);
      if (orbImg) ctx.drawImage(orbImg, -14, -14, 28, 28);
      ctx.restore();
      continue;
    }

    if (fx.kind === 'ice_spikes') {
      // Sharp emerging crystal ice spikes + frosty crystal core flash!
      const grow = Math.min(1, t * 3.8);
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45));
      const count = fx.spikes || 5;
      for (let k = 0; k < count; k++) {
        const ang = -Math.PI * 0.85 + (k / Math.max(1, count - 1)) * Math.PI * 0.7;
        const len = fx.r * (0.78 + (k % 2) * 0.36) * grow;
        const bx = fx.x + (k - (count - 1) * 0.5) * 8;
        const by = fx.y;
        const tipX = bx + Math.cos(ang) * len;
        const tipY = by + Math.sin(ang) * len;
        const perpX = -Math.sin(ang) * 5.8;
        const perpY = Math.cos(ang) * 5.8;
        ctx.fillStyle = k % 2 === 0 ? 'rgba(135, 238, 255, 0.9)' : 'rgba(56, 189, 248, 0.88)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(bx - perpX, by - perpY);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(bx + perpX, by + perpY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Additive crystalline frost starburst at spike base
      ctx.globalCompositeOperation = 'lighter';
      const starR = fx.r * 0.55 * (1 - t * 0.4);
      ctx.strokeStyle = '#e0faff';
      ctx.lineWidth = 1.6;
      for (let a = 0; a < 3; a++) {
        const rad = (a * Math.PI) / 3 + t * 0.4;
        ctx.beginPath();
        ctx.moveTo(fx.x - Math.cos(rad) * starR, fx.y - 4 - Math.sin(rad) * starR * 0.65);
        ctx.lineTo(fx.x + Math.cos(rad) * starR, fx.y - 4 + Math.sin(rad) * starR * 0.65);
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }

    if (fx.kind === 'ice_shard') {
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.rot || 0);
      ctx.fillStyle = '#ccf7ff';
      ctx.beginPath();
      ctx.moveTo(0, -fx.r);
      ctx.lineTo(fx.r * 0.55, 0);
      ctx.lineTo(0, fx.r);
      ctx.lineTo(-fx.r * 0.55, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      continue;
    }

    if (fx.kind === 'leaf') {
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.rot || 0);
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.ellipse(0, 0, fx.r, fx.r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    if (fx.kind === 'poison_cloud') {
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.72);
      const curR = fx.r * (0.45 + t * 0.75);
      const g = ctx.createRadialGradient(fx.x, fx.y, 2, fx.x, fx.y, curR);
      g.addColorStop(0, 'rgba(192, 132, 252, 0.85)');
      g.addColorStop(0.55, 'rgba(107, 33, 168, 0.6)');
      g.addColorStop(1, 'rgba(34, 197, 94, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, curR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    // Additive luminous elemental effects
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, 1 - t);

    if (fx.kind === 'fire_burst') {
      const curR = fx.r * (0.35 + t * 0.85);
      const g = ctx.createRadialGradient(fx.x, fx.y, 2, fx.x, fx.y, curR);
      g.addColorStop(0, '#fff7cc');
      g.addColorStop(0.35, '#ff8c1a');
      g.addColorStop(0.75, 'rgba(220, 38, 38, 0.6)');
      g.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, curR, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'flame_puff') {
      const curR = fx.r * (1 - t * 0.5);
      const g = ctx.createRadialGradient(fx.x, fx.y, 0.5, fx.x, fx.y, curR);
      g.addColorStop(0, '#fff3b0');
      g.addColorStop(0.5, '#ff6b1a');
      g.addColorStop(1, 'rgba(200, 30, 10, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, curR, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'flame_cone') {
      // Sweeping Flamethrower / Dragon Breath cone!
      const ang = Math.atan2(fx.y2 - fx.y, fx.x2 - fx.x);
      const len = Math.hypot(fx.x2 - fx.x, fx.y2 - fx.y) * Math.min(1, t * 3.5);
      ctx.translate(fx.x, fx.y);
      ctx.rotate(ang);
      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, '#fff6cc');
      g.addColorStop(0.45, fx.color || '#ff6b1a');
      g.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(len, -26);
      ctx.lineTo(len, 26);
      ctx.lineTo(0, 4);
      ctx.closePath();
      ctx.fill();
    } else if (fx.kind === 'blizzard') {
      // Rotating Blizzard Ice Cyclone!
      const curR = fx.r * (0.4 + t * 0.75);
      ctx.translate(fx.x, fx.y);
      ctx.rotate(t * Math.PI * 2.5);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3.5;
      for (let k = 0; k < 3; k++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, curR, 0, 1.35);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, curR * 0.85, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'psychic_nova') {
      const curR = fx.r * (0.25 + t * 0.95);
      ctx.strokeStyle = '#d946ef';
      ctx.lineWidth = 3.5 * (1 - t * 0.4);
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, curR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#f5d0fe';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, curR * 0.62, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'shadow_claw') {
      // Triple curved shadow/beast claw marks across target!
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.angle || -0.6);
      ctx.strokeStyle = fx.color || '#c066ff';
      ctx.lineWidth = 3.2 * (1 - t * 0.4);
      ctx.lineCap = 'round';
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(-18, k * 8 - 6);
        ctx.quadraticCurveTo(0, k * 8 + 4, 18, k * 8 - 4);
        ctx.stroke();
      }
    } else if (fx.kind === 'ring') {
      const curR = fx.r * (0.2 + t * 0.9);
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = (fx.lineWidth || 3) * (1 - t * 0.4);
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, curR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = fx.color;
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.2);
      ctx.fill();
    } else if (fx.kind === 'slash') {
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.angle);
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 5.5 * (1 - t * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, fx.r * (0.8 + t * 0.38), -1.1, 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, fx.r * (0.8 + t * 0.38), -0.82, 0.82);
      ctx.stroke();
    } else if (fx.kind === 'lightning') {
      ctx.strokeStyle = fx.color || '#ffe14d';
      ctx.lineWidth = (fx.thick ? 5 : 3.2) * (1 - t * 0.4);
      ctx.beginPath();
      ctx.moveTo(fx.x, fx.y);
      const segs = fx.thick ? 8 : 5;
      for (let s = 1; s < segs; s++) {
        const frac = s / segs;
        const amp = fx.thick ? 26 : 16;
        const jx = fx.x + (fx.x2 - fx.x) * frac + (Math.random() - 0.5) * amp;
        const jy = fx.y + (fx.y2 - fx.y) * frac + (Math.random() - 0.5) * amp;
        ctx.lineTo(jx, jy);
      }
      ctx.lineTo(fx.x2, fx.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = fx.thick ? 2.2 : 1.2;
      ctx.stroke();
    } else if (fx.kind === 'pillar') {
      const w = (fx.width || 40) * (1 - t * 0.4);
      const g = ctx.createLinearGradient(fx.x, fx.y + 12, fx.x, fx.y - 160);
      g.addColorStop(0, fx.color);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx.x - w * 0.5, fx.y - 160, w, 174);
    } else if (fx.kind === 'spark') {
      ctx.fillStyle = fx.color;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.r * (1 - t * 0.45), 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'beam') {
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = (fx.thick ? 12 : 6.5) * (1 - t * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx.x, fx.y);
      ctx.lineTo(fx.x2, fx.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (fx.thick ? 4.5 : 2.2) * (1 - t * 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// Draw status effect overlays directly on top of affected monsters (Ice Crystal encasement, Burning flames, Shocked static!)
export function drawUnitStatusOverlays(ctx, u, x, y, half, time) {
  // 1. FROST / FROZEN ICE CRYSTAL SHELL + GLITTERING SNOWFLAKES (100% iOS Safari hardware accelerated!)
  if (u.slowTimer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.82, 0.42 + u.slowTimer * 0.18);
    // Faceted translucent ice prism hugging the chilled/frozen creature
    ctx.fillStyle = 'rgba(108, 229, 255, 0.36)';
    ctx.strokeStyle = '#e0faff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y - half * 0.68);
    ctx.lineTo(x + half * 0.64, y - half * 0.1);
    ctx.lineTo(x + half * 0.5, y + half * 0.46);
    ctx.lineTo(x - half * 0.5, y + half * 0.46);
    ctx.lineTo(x - half * 0.64, y - half * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Internal specular crystal ridge
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - half * 0.68);
    ctx.lineTo(x - half * 0.12, y + half * 0.08);
    ctx.lineTo(x + half * 0.5, y + half * 0.46);
    ctx.stroke();
    // 2 twinkling frost sparkles around the ice prism
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 2; k++) {
      const sx = x + Math.sin(time * 5 + k * 3.1 + u.animSeed) * (half * 0.55);
      const sy = y - half * 0.3 + Math.cos(time * 4 + k * 2.4 + u.animSeed) * (half * 0.32);
      ctx.beginPath();
      ctx.moveTo(sx - 3.5, sy); ctx.lineTo(sx + 3.5, sy);
      ctx.moveTo(sx, sy - 3.5); ctx.lineTo(sx, sy + 3.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. BURNING TEARDROP FIRE TONGUES (2-layer glowing flames licking upward!)
  if (u.burnTimer > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      const cycle = ((time * 1.9 + k * 0.33 + u.animSeed) % 1);
      const fx = x + Math.sin(time * 10 + k * 2.1 + u.animSeed) * (half * 0.38);
      const fy = y + half * 0.18 - cycle * (half * 0.95);
      const fr = (5.5 + (k % 2) * 2.5) * (1 - cycle * 0.55);
      // Outer blazing orange flame teardrop
      ctx.fillStyle = 'rgba(255, 90, 20, 0.82)';
      ctx.beginPath();
      ctx.moveTo(fx, fy - fr * 1.6);
      ctx.quadraticCurveTo(fx + fr, fy, fx, fy + fr * 0.9);
      ctx.quadraticCurveTo(fx - fr, fy, fx, fy - fr * 1.6);
      ctx.fill();
      // Inner incandescent gold-white core
      ctx.fillStyle = 'rgba(255, 240, 145, 0.9)';
      ctx.beginPath();
      ctx.arc(fx, fy + fr * 0.1, fr * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. SHOCKED ELECTRIC STATIC (crackling jagged yellow-white bolts!)
  if (u.shockTimer > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let b = 0; b < 2; b++) {
      const ox = x + (Math.random() - 0.5) * half * 0.95;
      const oy = y + (Math.random() - 0.5) * half * 0.75;
      ctx.strokeStyle = b === 0 ? '#ffe14d' : '#ffffff';
      ctx.lineWidth = b === 0 ? 2.0 : 1.1;
      ctx.beginPath();
      ctx.moveTo(ox - 9, oy - 6);
      ctx.lineTo(ox + 2, oy - 1);
      ctx.lineTo(ox - 3, oy + 4);
      ctx.lineTo(ox + 10, oy + 7);
      ctx.stroke();
    }
    ctx.restore();
  }
}
