// High-Craft 10-School Original Dark-Fantasy Combat VFX Engine (100% Hardware-Accelerated Canvas 2D)
// Features: Radial Tesla Lightning Spray, Solid Hexagonal Ice Prison Freeze Block, Sky Meteors,
// Bubbling Lava Pools, Tidal Knockback Waves, Emerald Healing Beams, Blink Afterimages, Gravity Vortices,
// Magic Cast Sigils, Ground Fissures, Energy Shield Domes & Shatter Particles!

import { assets } from './assets.js';

export function resolveVisualSchool(unitDef) {
  if (!unitDef) return 'normal';
  return unitDef.school || unitDef.atk || 'normal';
}

export const SCHOOL_STYLE = {
  fire:      { main: '#ff6b2b', hi: '#ffe066', dark: '#8c1d0b', ultName: '🔥 烈焰风暴' },
  ice:       { main: '#6ce5ff', hi: '#e8fbff', dark: '#1a658f', ultName: '❄️ 绝对零度' },
  water:     { main: '#3399ff', hi: '#c2ecff', dark: '#0e3c78', ultName: '💧 极光水炮' },
  lightning: { main: '#ffe14d', hi: '#ffffff', dark: '#8a6200', ultName: '⚡ 弧光雷网' },
  grass:     { main: '#4ad66d', hi: '#d8ffd0', dark: '#165928', ultName: '🌿 飞叶风暴' },
  poison:    { main: '#a855f7', hi: '#e9d5ff', dark: '#3b0764', ultName: '☠ 剧毒新星' },
  psychic:   { main: '#c066ff', hi: '#f5d0ff', dark: '#420c6e', ultName: '👁 引力星爆' },
  fighter:   { main: '#f59e0b', hi: '#fef3c7', dark: '#78350f', ultName: '✊ 裂地崩拳' },
  dragon:    { main: '#ff9500', hi: '#fff1b8', dark: '#7a1c1c', ultName: '🐉 灭世龙焰' },
  normal:    { main: '#e2e8f0', hi: '#ffffff', dark: '#475569', ultName: '✦ 音速连矢' },
};

// Keep human lane crisp (<= 96) and AI lanes ultra-lean (<= 20, zero micro-sparks) for locked 60 FPS on mobile!
export function pushVfx(player, fx) {
  if (!player || !player.vfx) return;
  const isMicro = fx.kind === 'spark' || fx.kind === 'scorch' || fx.kind === 'ice_shard' || fx.kind === 'flame_puff' || fx.kind === 'leaf';
  if (player.isHuman === false && isMicro) return;
  const cap = player.isHuman === false ? 20 : 96;
  if (player.vfx.length >= cap) {
    const idx = player.vfx.findIndex(v => v.kind === 'spark' || v.kind === 'scorch' || v.kind === 'ice_shard' || v.kind === 'flame_puff');
    if (idx >= 0) player.vfx.splice(idx, 1);
    else player.vfx.shift();
  }
  player.vfx.push(fx);
}

// Spawn radial Tesla Coil lightning arc spray shooting outward from (x,y) to multiple targets!
export function spawnTeslaSpray(player, cx, cy, targets, radius = 115, isUlt = false) {
  // Central electromagnetic discharge halo + spinning cast sigil
  pushVfx(player, {
    kind: 'cast_sigil', x: cx, y: cy + 8, r: isUlt ? 48 : 30,
    color: '#6ce5ff', life: 0.34, maxLife: 0.34,
  });
  pushVfx(player, {
    kind: 'ring', x: cx, y: cy - 4, r: isUlt ? radius : radius * 0.72,
    color: '#ffe14d', life: 0.28, maxLife: 0.28, lineWidth: isUlt ? 4 : 2.6,
  });

  // Main arcs directly to every struck enemy!
  for (const t of targets) {
    pushVfx(player, {
      kind: 'lightning',
      x: cx, y: cy - 10, x2: t.x, y2: t.y - 8,
      color: isUlt ? '#7dd3fc' : '#ffe14d',
      thick: isUlt,
      life: isUlt ? 0.32 : 0.24, maxLife: isUlt ? 0.32 : 0.24,
    });
    // Crackling spark burst at target feet
    pushVfx(player, {
      kind: 'ring', x: t.x, y: t.y, r: isUlt ? 34 : 24,
      color: '#ffe14d', life: 0.22, maxLife: 0.22, lineWidth: 2.2,
    });
  }

  // Extra ambient outward radial lightning tendrils so the electric spray looks unmistakably 360-degree!
  const strayCount = isUlt ? 6 : 3;
  for (let i = 0; i < strayCount; i++) {
    const ang = (i / strayCount) * Math.PI * 2 + Math.random() * 0.7;
    const len = (isUlt ? 0.85 : 0.58) * radius * (0.75 + Math.random() * 0.35);
    pushVfx(player, {
      kind: 'lightning',
      x: cx, y: cy - 8,
      x2: cx + Math.cos(ang) * len,
      y2: cy - 8 + Math.sin(ang) * len * 0.72,
      color: i % 2 === 0 ? '#ffe14d' : '#7dd3fc',
      life: 0.2, maxLife: 0.2,
    });
  }
}

// Spawn dramatic solid Freeze Snap burst (used when Frost Phoenix / Frost Golem freezes an attacker!)
export function spawnFreezeSnap(player, x, y, power = 1.0) {
  pushVfx(player, { kind: 'frost_patch', x, y: y + 8, r: 36 * power, life: 2.2, maxLife: 2.2 });
  pushVfx(player, { kind: 'ice_spikes', x, y: y + 6, r: 32 * power, spikes: 6, life: 0.65, maxLife: 0.65 });
  pushVfx(player, { kind: 'ring', x, y, r: 44 * power, color: '#a5f3fc', life: 0.34, maxLife: 0.34, lineWidth: 3.2 });
  const n = Math.min(10, Math.round(7 * power));
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const spd = 55 + Math.random() * 90 * power;
    pushVfx(player, {
      kind: 'ice_shard', x, y: y - 4,
      vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 40,
      rot: Math.random() * Math.PI, r: 4.5 + Math.random() * 3.5,
      life: 0.42 + Math.random() * 0.18, maxLife: 0.6,
    });
  }
}

// Dramatic prismatic rainbow-gold MEGA Evolution burst!
export function spawnMegaBurst(player, x, y) {
  pushVfx(player, { kind: 'cast_sigil', x, y: y + 10, r: 72, color: '#ffe066', life: 0.95, maxLife: 0.95 });
  pushVfx(player, { kind: 'mega_helix', x, y, life: 0.9, maxLife: 0.9 });
  pushVfx(player, { kind: 'pillar', x, y, color: '#f0abfc', width: 56, life: 0.78, maxLife: 0.78 });
  pushVfx(player, { kind: 'pillar', x, y, color: '#ffe066', width: 28, life: 0.65, maxLife: 0.65 });
  pushVfx(player, { kind: 'ring', x, y, r: 105, color: '#ffe066', life: 0.62, maxLife: 0.62, lineWidth: 4.5 });
  pushVfx(player, { kind: 'ring', x, y, r: 145, color: '#e879f9', life: 0.75, maxLife: 0.75, lineWidth: 3.5 });
  pushVfx(player, { kind: 'ring', x, y, r: 185, color: '#38bdf8', life: 0.85, maxLife: 0.85, lineWidth: 2.5 });
  const palette = ['#ffe066', '#ff6b6b', '#e879f9', '#38bdf8', '#4ade80', '#ffffff'];
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2;
    const spd = 75 + Math.random() * 145;
    pushVfx(player, {
      kind: 'spark', x, y: y - 10,
      vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 65,
      color: palette[i % palette.length],
      r: 3 + Math.random() * 3,
      life: 0.55 + Math.random() * 0.3, maxLife: 0.85,
    });
  }
}

export function spawnElementalImpact(player, x, y, school, power = 1.0) {
  const st = SCHOOL_STYLE[school] || SCHOOL_STYLE.normal;

  if (school === 'fire') {
    pushVfx(player, { kind: 'scorch', x, y: y + 8, r: 24 * power, color: '#ff551a', life: 1.6, maxLife: 1.6 });
    pushVfx(player, { kind: 'fire_burst', x, y, r: 36 * power, life: 0.36, maxLife: 0.36 });
    const n = Math.min(10, Math.round(5 * power));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 82 * power;
      pushVfx(player, {
        kind: 'flame_puff',
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * spd * 0.6,
        vy: -48 - Math.random() * 75,
        r: 4.5 + Math.random() * 5 * power,
        life: 0.36 + Math.random() * 0.24, maxLife: 0.6,
      });
    }
  } else if (school === 'ice') {
    pushVfx(player, { kind: 'frost_patch', x, y: y + 8, r: 30 * power, life: 1.9, maxLife: 1.9 });
    pushVfx(player, { kind: 'ice_spikes', x, y: y + 6, r: 28 * power, spikes: power > 1.2 ? 7 : 5, life: 0.58, maxLife: 0.58 });
    const n = Math.min(10, Math.round(5 * power));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 48 + Math.random() * 95 * power;
      pushVfx(player, {
        kind: 'ice_shard', x, y,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 35,
        rot: Math.random() * Math.PI, r: 4 + Math.random() * 4 * power,
        life: 0.38 + Math.random() * 0.2, maxLife: 0.58,
      });
    }
  } else if (school === 'water') {
    pushVfx(player, { kind: 'ring', x, y: y + 4, r: 36 * power, color: '#4cc9ff', life: 0.38, maxLife: 0.38, lineWidth: 3.2 });
    pushVfx(player, { kind: 'ring', x, y: y + 4, r: 22 * power, color: '#d6f4ff', life: 0.25, maxLife: 0.25, lineWidth: 2 });
    const n = Math.min(9, Math.round(5 * power));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 42 + Math.random() * 88 * power;
      pushVfx(player, {
        kind: 'spark', x, y,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 45,
        color: i % 2 === 0 ? '#6ce5ff' : '#d6f4ff',
        r: 2.6 + Math.random() * 2.5,
        life: 0.32 + Math.random() * 0.16, maxLife: 0.48,
      });
    }
  } else if (school === 'lightning') {
    pushVfx(player, { kind: 'ring', x, y, r: 34 * power, color: '#ffe14d', life: 0.28, maxLife: 0.28, lineWidth: 3 });
    for (let i = 0; i < 4; i++) {
      const ang = Math.random() * Math.PI * 2;
      const len = 20 + Math.random() * 24 * power;
      pushVfx(player, {
        kind: 'lightning',
        x, y, x2: x + Math.cos(ang) * len, y2: y + Math.sin(ang) * len,
        color: i % 2 === 0 ? '#ffe14d' : '#7dd3fc', life: 0.2, maxLife: 0.2,
      });
    }
  } else if (school === 'grass') {
    pushVfx(player, { kind: 'ring', x, y, r: 30 * power, color: '#4ad66d', life: 0.32, maxLife: 0.32, lineWidth: 2.5 });
    for (let i = 0; i < Math.round(5 * power); i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 78;
      pushVfx(player, {
        kind: 'leaf', x, y,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 20,
        rot: ang, r: 5.5 + Math.random() * 3,
        life: 0.4, maxLife: 0.4,
      });
    }
  } else if (school === 'poison') {
    pushVfx(player, { kind: 'poison_cloud', x, y, r: 38 * power, life: 0.72, maxLife: 0.72 });
  } else if (school === 'psychic') {
    pushVfx(player, { kind: 'psychic_nova', x, y, r: 42 * power, life: 0.4, maxLife: 0.4 });
  } else if (school === 'fighter') {
    pushVfx(player, { kind: 'ground_crack', x, y: y + 8, r: 36 * power, seed: Math.random() * 10, life: 1.5, maxLife: 1.5 });
    pushVfx(player, { kind: 'ring', x, y, r: 40 * power, color: '#fbbf24', life: 0.3, maxLife: 0.3, lineWidth: 3.6 });
    for (let i = 0; i < 6; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 50 + Math.random() * 88;
      pushVfx(player, {
        kind: 'spark', x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 50,
        color: i % 2 === 0 ? '#d99b52' : '#78716c', r: 3 + Math.random() * 2, life: 0.36, maxLife: 0.36,
      });
    }
  } else if (school === 'dragon') {
    pushVfx(player, { kind: 'scorch', x, y: y + 8, r: 34 * power, color: '#ff551a', life: 1.8, maxLife: 1.8 });
    pushVfx(player, { kind: 'fire_burst', x, y, r: 46 * power, life: 0.4, maxLife: 0.4 });
    pushVfx(player, { kind: 'ring', x, y, r: 54 * power, color: '#ffae2b', life: 0.38, maxLife: 0.38, lineWidth: 3.8 });
  } else {
    pushVfx(player, { kind: 'ring', x, y, r: 26 * power, color: st.main, life: 0.24, maxLife: 0.24, lineWidth: 2.2 });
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
    } else if (fx.kind === 'flame_puff' || fx.kind === 'heal_plus') {
      fx.x += (fx.vx || 0) * dt;
      fx.y += (fx.vy || -38) * dt;
      if (fx.vx) fx.vx *= 0.96;
    } else if (fx.kind === 'leaf') {
      fx.x += fx.vx * dt;
      fx.y += fx.vy * dt;
      fx.rot += 11 * dt;
    }
    if (fx.life <= 0) vfxList.splice(i, 1);
  }
}

// Draw ground-layer decals FIRST (underneath sprites: scorch, frost, lava pools, cracks, cast sigils!)
export function drawGroundDecals(ctx, vfxList, time = 0) {
  for (const fx of vfxList) {
    if (
      fx.kind !== 'scorch' &&
      fx.kind !== 'frost_patch' &&
      fx.kind !== 'ground_crack' &&
      fx.kind !== 'lava_pool' &&
      fx.kind !== 'cast_sigil' &&
      fx.kind !== 'vortex'
    ) continue;

    const t = 1 - fx.life / fx.maxLife;
    const alpha = Math.min(1, fx.life / Math.max(0.35, fx.maxLife * 0.4));
    ctx.save();

    if (fx.kind === 'scorch') {
      ctx.globalAlpha = alpha * 0.72;
      const g = ctx.createRadialGradient(fx.x, fx.y, 2, fx.x, fx.y, fx.r);
      g.addColorStop(0, 'rgba(255, 110, 28, 0.78)');
      g.addColorStop(0.45, 'rgba(70, 20, 8, 0.68)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(fx.x, fx.y, fx.r, fx.r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'lava_pool') {
      // Bubbling active magma hazard zone!
      ctx.globalAlpha = alpha * 0.85;
      const pulse = 1 + Math.sin(time * 8 + fx.x) * 0.06;
      const r = fx.r * pulse;
      const g = ctx.createRadialGradient(fx.x, fx.y, 4, fx.x, fx.y, r);
      g.addColorStop(0, 'rgba(255, 240, 120, 0.92)');
      g.addColorStop(0.45, 'rgba(255, 92, 20, 0.78)');
      g.addColorStop(0.82, 'rgba(130, 18, 8, 0.62)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(fx.x, fx.y, r, r * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 215, 110, 0.7)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(fx.x, fx.y, r * 0.72, r * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'frost_patch') {
      ctx.globalAlpha = alpha * 0.78;
      const g = ctx.createRadialGradient(fx.x, fx.y, 2, fx.x, fx.y, fx.r);
      g.addColorStop(0, 'rgba(195, 248, 255, 0.8)');
      g.addColorStop(0.55, 'rgba(56, 189, 248, 0.48)');
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(fx.x, fx.y, fx.r, fx.r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(230, 250, 255, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(fx.x, fx.y, fx.r * 0.74, fx.r * 0.41, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'ground_crack') {
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = 'rgba(14, 9, 6, 0.9)';
      ctx.lineWidth = 2.5;
      for (let k = 0; k < 7; k++) {
        const ang = (k / 7) * Math.PI * 2 + (fx.seed || 0);
        const len = fx.r * (0.65 + ((k * 37) % 10) * 0.04);
        ctx.beginPath();
        ctx.moveTo(fx.x, fx.y);
        ctx.lineTo(fx.x + Math.cos(ang + 0.14) * len * 0.5, fx.y + Math.sin(ang + 0.14) * len * 0.28);
        ctx.lineTo(fx.x + Math.cos(ang) * len, fx.y + Math.sin(ang) * len * 0.55);
        ctx.stroke();
      }
    } else if (fx.kind === 'cast_sigil') {
      // Rotating geometric elemental magic circle under caster!
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, 1 - t) * 0.9;
      ctx.translate(fx.x, fx.y);
      ctx.scale(1, 0.56);
      ctx.rotate(t * Math.PI * 2.2);
      const r = fx.r * (0.75 + t * 0.38);
      ctx.strokeStyle = fx.color || '#ffe14d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      // Inscribed hexagram triangle pair
      ctx.lineWidth = 1.4;
      for (let tri = 0; tri < 2; tri++) {
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI * 2) / 3 + tri * Math.PI;
          const px = Math.cos(a) * r * 0.88;
          const py = Math.sin(a) * r * 0.88;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    } else if (fx.kind === 'vortex') {
      // Swirling Amethyst Void Gravity Vortex!
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.85;
      ctx.translate(fx.x, fx.y);
      ctx.scale(1, 0.62);
      ctx.rotate(-time * 7);
      const r = fx.r * (0.85 + Math.sin(t * Math.PI) * 0.2);
      const g = ctx.createRadialGradient(0, 0, 3, 0, 0, r);
      g.addColorStop(0, 'rgba(30, 8, 56, 0.95)');
      g.addColorStop(0.55, 'rgba(192, 102, 255, 0.65)');
      g.addColorStop(1, 'rgba(120, 40, 210, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 2.4;
      for (let arm = 0; arm < 3; arm++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, 0, 1.5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

// Draw elemental projectiles (fireballs, crystal ice spears, razor leaves, shadow orbs, steel feathers!)
export function drawProjectiles(ctx, projectiles, time) {
  for (const p of projectiles) {
    const ang = Math.atan2(p.vy, p.vx);
    const school = p.school || 'normal';
    const r = p.radius || 5;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);

    if (school === 'fire' || school === 'dragon') {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 1, -r * 1.4, 0, r * 3.4);
      g.addColorStop(0, '#fff7cc');
      g.addColorStop(0.3, '#ff8811');
      g.addColorStop(0.7, 'rgba(230, 42, 16, 0.68)');
      g.addColorStop(1, 'rgba(230, 42, 16, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(r * 1.8, 0);
      ctx.quadraticCurveTo(0, -r * 1.35, -r * 4.0, 0);
      ctx.quadraticCurveTo(0, r * 1.35, r * 1.8, 0);
      ctx.fill();
    } else if (school === 'ice') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#a5f3fc';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(r * 2.6, 0);
      ctx.lineTo(-r * 0.3, -r * 0.9);
      ctx.lineTo(-r * 2.8, 0);
      ctx.lineTo(-r * 0.3, r * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (school === 'grass') {
      ctx.rotate(time * 18);
      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = '#dcfce7';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.8, r * 0.76, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (school === 'psychic' || school === 'poison') {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.2);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.42, school === 'poison' ? '#a855f7' : '#d946ef');
      g.addColorStop(1, 'rgba(90, 20, 150, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = r * 1.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 1.1, 0);
      ctx.lineTo(-r * 3.0, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Draw foreground spell VFX (above creatures!)
export function drawForegroundVfx(ctx, vfxList) {
  for (const fx of vfxList) {
    if (
      fx.kind === 'scorch' ||
      fx.kind === 'frost_patch' ||
      fx.kind === 'ground_crack' ||
      fx.kind === 'lava_pool' ||
      fx.kind === 'cast_sigil' ||
      fx.kind === 'vortex'
    ) continue;

    const t = 1 - fx.life / fx.maxLife;
    ctx.save();

    if (fx.kind === 'orb_throw') {
      const cx = fx.x + (fx.x2 - fx.x) * t;
      const cy = fx.y + (fx.y2 - fx.y) * t - Math.sin(t * Math.PI) * 58;
      const orbImg = assets.getSprite('soul_orb');
      ctx.translate(cx, cy);
      ctx.rotate(t * Math.PI * 3);
      if (orbImg) ctx.drawImage(orbImg, -15, -15, 30, 30);
      ctx.restore();
      continue;
    }

    if (fx.kind === 'ice_spikes') {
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
        ctx.fillStyle = k % 2 === 0 ? 'rgba(135, 238, 255, 0.92)' : 'rgba(56, 189, 248, 0.88)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(bx - perpX, by - perpY);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(bx + perpX, by + perpY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'lighter';
      const starR = fx.r * 0.58 * (1 - t * 0.4);
      ctx.strokeStyle = '#e0faff';
      ctx.lineWidth = 1.7;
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
      ctx.fillStyle = '#d4faff';
      ctx.beginPath();
      ctx.moveTo(0, -fx.r);
      ctx.lineTo(fx.r * 0.58, 0);
      ctx.lineTo(0, fx.r);
      ctx.lineTo(-fx.r * 0.58, 0);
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
      ctx.ellipse(0, 0, fx.r, fx.r * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    if (fx.kind === 'poison_cloud') {
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.76);
      const curR = fx.r * (0.45 + t * 0.75);
      const g = ctx.createRadialGradient(fx.x, fx.y, 2, fx.x, fx.y, curR);
      g.addColorStop(0, 'rgba(192, 132, 252, 0.88)');
      g.addColorStop(0.55, 'rgba(107, 33, 168, 0.64)');
      g.addColorStop(1, 'rgba(34, 197, 94, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, curR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    if (fx.kind === 'heal_plus') {
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(fx.x - 5, fx.y); ctx.lineTo(fx.x + 5, fx.y);
      ctx.moveTo(fx.x, fx.y - 5); ctx.lineTo(fx.x, fx.y + 5);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    // Additive luminous spell effects
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, 1 - t);

    if (fx.kind === 'sky_meteor') {
      // Blazing falling meteor slamming down onto target!
      const prog = Math.min(1, t * 1.4);
      const mx = fx.x + (1 - prog) * 58;
      const my = fx.y - (1 - prog) * 165;
      const grad = ctx.createLinearGradient(mx, my, mx + 36, my - 88);
      grad.addColorStop(0, '#fff7cc');
      grad.addColorStop(0.45, '#ff7b1a');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + 34, my - 82);
      ctx.stroke();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(mx, my, 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'tidal_wave') {
      // Sweeping translucent aqua wave crest pushing enemies!
      const ang = fx.angle || 0;
      const dist = 16 + t * 56;
      ctx.translate(fx.x + Math.cos(ang) * dist, fx.y + Math.sin(ang) * dist);
      ctx.rotate(ang);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 8 * (1 - t * 0.4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-18, 0, 36 + t * 18, -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#e0f7ff';
      ctx.lineWidth = 3 * (1 - t * 0.4);
      ctx.beginPath();
      ctx.arc(-14, 0, 36 + t * 18, -0.82, 0.82);
      ctx.stroke();
    } else if (fx.kind === 'heal_beam') {
      // Curved luminous emerald healing tether!
      const midX = (fx.x + fx.x2) * 0.5;
      const midY = (fx.y + fx.y2) * 0.5 - 32;
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 5 * (1 - t * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx.x, fx.y);
      ctx.quadraticCurveTo(midX, midY, fx.x2, fx.y2);
      ctx.stroke();
      ctx.strokeStyle = '#d1fae5';
      ctx.lineWidth = 2 * (1 - t * 0.5);
      ctx.stroke();
    } else if (fx.kind === 'blink_trail') {
      // High-speed lightning/shadow blink streak!
      ctx.strokeStyle = fx.color || '#ffe14d';
      ctx.lineWidth = 9 * (1 - t);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx.x, fx.y);
      ctx.lineTo(fx.x2, fx.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * (1 - t);
      ctx.stroke();
    } else if (fx.kind === 'fire_burst') {
      const curR = fx.r * (0.35 + t * 0.85);
      const g = ctx.createRadialGradient(fx.x, fx.y, 2, fx.x, fx.y, curR);
      g.addColorStop(0, '#fff7cc');
      g.addColorStop(0.35, '#ff8c1a');
      g.addColorStop(0.75, 'rgba(220, 38, 38, 0.62)');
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
      const ang = Math.atan2(fx.y2 - fx.y, fx.x2 - fx.x);
      const len = Math.max(48, Math.hypot(fx.x2 - fx.x, fx.y2 - fx.y)) * Math.min(1, t * 3.5);
      ctx.translate(fx.x, fx.y);
      ctx.rotate(ang);
      const spread = fx.wide ? 42 : 28;
      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, '#fff9d6');
      g.addColorStop(0.45, fx.color || '#ff6b1a');
      g.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(len, -spread);
      ctx.lineTo(len, spread);
      ctx.lineTo(0, 5);
      ctx.closePath();
      ctx.fill();
    } else if (fx.kind === 'blizzard') {
      const curR = fx.r * (0.4 + t * 0.78);
      ctx.translate(fx.x, fx.y);
      ctx.rotate(t * Math.PI * 2.8);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 4;
      for (let k = 0; k < 4; k++) {
        ctx.rotate((Math.PI * 2) / 4);
        ctx.beginPath();
        ctx.arc(0, 0, curR, 0, 1.25);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(186, 230, 253, 0.3)';
      ctx.beginPath();
      ctx.arc(0, 0, curR * 0.85, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'psychic_nova') {
      const curR = fx.r * (0.25 + t * 0.95);
      ctx.strokeStyle = '#d946ef';
      ctx.lineWidth = 3.8 * (1 - t * 0.4);
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, curR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#f5d0fe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, curR * 0.62, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'shadow_claw') {
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.angle || -0.6);
      ctx.strokeStyle = fx.color || '#c066ff';
      ctx.lineWidth = 3.4 * (1 - t * 0.4);
      ctx.lineCap = 'round';
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(-20, k * 8 - 6);
        ctx.quadraticCurveTo(0, k * 8 + 4, 20, k * 8 - 4);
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
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.22);
      ctx.fill();
    } else if (fx.kind === 'slash') {
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.angle);
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 5.8 * (1 - t * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, fx.r * (0.8 + t * 0.38), -1.12, 1.12);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, fx.r * (0.8 + t * 0.38), -0.84, 0.84);
      ctx.stroke();
    } else if (fx.kind === 'lightning') {
      // Multi-layered glowing forked lightning bolt (outer glow + crisp white plasma core!)
      const segs = fx.thick ? 8 : 6;
      const pts = [{ x: fx.x, y: fx.y }];
      const amp = fx.thick ? 26 : 16;
      for (let s = 1; s < segs; s++) {
        const frac = s / segs;
        pts.push({
          x: fx.x + (fx.x2 - fx.x) * frac + (Math.random() - 0.5) * amp,
          y: fx.y + (fx.y2 - fx.y) * frac + (Math.random() - 0.5) * amp,
        });
      }
      pts.push({ x: fx.x2, y: fx.y2 });

      // Wide colored aura stroke
      ctx.strokeStyle = fx.color || '#ffe14d';
      ctx.lineWidth = (fx.thick ? 6.5 : 4.2) * (1 - t * 0.35);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();

      // White incandescent core
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (fx.thick ? 2.5 : 1.5) * (1 - t * 0.35);
      ctx.stroke();
    } else if (fx.kind === 'pillar') {
      const w = (fx.width || 42) * (1 - t * 0.4);
      const g = ctx.createLinearGradient(fx.x, fx.y + 12, fx.x, fx.y - 175);
      g.addColorStop(0, fx.color);
      g.addColorStop(0.55, '#ffffff');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx.x - w * 0.5, fx.y - 175, w, 188);
    } else if (fx.kind === 'spark') {
      ctx.fillStyle = fx.color;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.r * (1 - t * 0.45), 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'global_burn_wave') {
      // Sweeping crimson-gold heatwave ring from Fire Spirit Global Burn passive!
      const curR = 24 + t * fx.r;
      ctx.translate(fx.x, fx.y);
      ctx.scale(1, 0.62);
      const grad = ctx.createRadialGradient(0, 0, Math.max(2, curR * 0.72), 0, 0, curR);
      grad.addColorStop(0, 'rgba(255, 80, 15, 0)');
      grad.addColorStop(0.76, 'rgba(255, 110, 25, 0.28)');
      grad.addColorStop(0.93, 'rgba(255, 224, 102, 0.72)');
      grad.addColorStop(1, 'rgba(255, 80, 15, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = fx.color || '#ff7b29';
      ctx.lineWidth = 4.2 * (1 - t * 0.55);
      ctx.beginPath();
      ctx.arc(0, 0, curR * 0.94, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'mega_helix') {
      // Dual spiraling DNA starlight ribbons rising during MEGA Evolution!
      const maxH = 148;
      const colors = ['#ffe066', '#e879f9'];
      for (let strand = 0; strand < 2; strand++) {
        ctx.strokeStyle = colors[strand];
        ctx.lineWidth = 4.5 * (1 - t * 0.35);
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let s = 0; s <= 18; s++) {
          const frac = s / 18;
          const ang = frac * Math.PI * 4 + t * Math.PI * 5 + strand * Math.PI;
          const rad = (34 * (1 - frac * 0.45)) * (1 + t * 0.35);
          const px = fx.x + Math.cos(ang) * rad;
          const py = fx.y + 12 - frac * maxH * Math.min(1, t * 2.2);
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    } else if (fx.kind === 'beam') {
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = (fx.thick ? 13 : 7) * (1 - t * 0.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx.x, fx.y);
      ctx.lineTo(fx.x2, fx.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (fx.thick ? 4.8 : 2.4) * (1 - t * 0.45);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// Draw status effect overlays directly on affected units (Solid Ice Prison Block, Chill Frost, Shield Dome, Flames, Static!)
export function drawUnitStatusOverlays(ctx, u, x, y, half, time) {
  // 0. ENERGY SHIELD DOME (Iron Wall / Frost Shield!)
  if ((u.shieldHp || 0) > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = half * 0.96;
    const g = ctx.createRadialGradient(x, y, r * 0.4, x, y, r);
    g.addColorStop(0, 'rgba(250, 204, 21, 0.04)');
    g.addColorStop(0.8, 'rgba(250, 204, 21, 0.28)');
    g.addColorStop(1, 'rgba(254, 240, 138, 0.62)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y - 2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  // 1. SOLID FROZEN ICE PRISON BLOCK (u.freezeTimer > 0 — completely immobilized inside crystal ice!)
  if ((u.freezeTimer || 0) > 0) {
    ctx.save();
    const w = half * 0.86;
    const h = half * 0.92;
    // Translucent deep crystal-ice prism encasing the ENTIRE frozen creature!
    const grad = ctx.createLinearGradient(x - w, y - h, x + w, y + h);
    grad.addColorStop(0, 'rgba(224, 250, 255, 0.72)');
    grad.addColorStop(0.45, 'rgba(56, 189, 248, 0.56)');
    grad.addColorStop(1, 'rgba(14, 116, 144, 0.64)');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.35, y - h * 0.95);
    ctx.lineTo(x + w * 0.55, y - h * 0.82);
    ctx.lineTo(x + w * 0.92, y - h * 0.08);
    ctx.lineTo(x + w * 0.68, y + h * 0.65);
    ctx.lineTo(x - w * 0.68, y + h * 0.65);
    ctx.lineTo(x - w * 0.9, y - h * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp faceted inner glass reflection lines!
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.35, y - h * 0.95);
    ctx.lineTo(x + w * 0.05, y - h * 0.1);
    ctx.lineTo(x + w * 0.68, y + h * 0.65);
    ctx.moveTo(x + w * 0.05, y - h * 0.1);
    ctx.lineTo(x - w * 0.68, y + h * 0.65);
    ctx.stroke();

    // Bright glint star on top-left corner of ice cube
    ctx.globalCompositeOperation = 'lighter';
    const gx = x - w * 0.28, gy = y - h * 0.52;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx - 6, gy); ctx.lineTo(gx + 6, gy);
    ctx.moveTo(gx, gy - 6); ctx.lineTo(gx, gy + 6);
    ctx.stroke();
    ctx.restore();
  } else if ((u.slowTimer || 0) > 0) {
    // 1b. Lighter Frost Chill Encasement around feet (slowed, not fully frozen)
    ctx.save();
    ctx.globalAlpha = Math.min(0.75, 0.38 + u.slowTimer * 0.16);
    ctx.fillStyle = 'rgba(108, 229, 255, 0.34)';
    ctx.strokeStyle = '#e0faff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y - half * 0.45);
    ctx.lineTo(x + half * 0.58, y);
    ctx.lineTo(x + half * 0.48, y + half * 0.46);
    ctx.lineTo(x - half * 0.48, y + half * 0.46);
    ctx.lineTo(x - half * 0.58, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 2. BURNING TEARDROP FIRE TONGUES
  if ((u.burnTimer || 0) > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      const cycle = ((time * 2.0 + k * 0.33 + u.animSeed) % 1);
      const fx = x + Math.sin(time * 10 + k * 2.1 + u.animSeed) * (half * 0.38);
      const fy = y + half * 0.18 - cycle * (half * 0.96);
      const fr = (5.5 + (k % 2) * 2.5) * (1 - cycle * 0.55);
      ctx.fillStyle = 'rgba(255, 90, 20, 0.84)';
      ctx.beginPath();
      ctx.moveTo(fx, fy - fr * 1.65);
      ctx.quadraticCurveTo(fx + fr, fy, fx, fy + fr * 0.9);
      ctx.quadraticCurveTo(fx - fr, fy, fx, fy - fr * 1.65);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 240, 145, 0.92)';
      ctx.beginPath();
      ctx.arc(fx, fy + fr * 0.1, fr * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. SHOCKED ELECTRIC STATIC ARCS
  if ((u.shockTimer || 0) > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let b = 0; b < 2; b++) {
      const ox = x + (Math.random() - 0.5) * half * 0.95;
      const oy = y + (Math.random() - 0.5) * half * 0.75;
      ctx.strokeStyle = b === 0 ? '#ffe14d' : '#ffffff';
      ctx.lineWidth = b === 0 ? 2.1 : 1.1;
      ctx.beginPath();
      ctx.moveTo(ox - 10, oy - 6);
      ctx.lineTo(ox + 2, oy - 1);
      ctx.lineTo(ox - 3, oy + 4);
      ctx.lineTo(ox + 10, oy + 7);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. HIT IMPACT FLASH RING (100% iOS Safari hardware accelerated!)
  if ((u.hitFlash || 0) > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.65, u.hitFlash * 5.2);
    const g = ctx.createRadialGradient(x, y - 4, 2, x, y - 4, half * 0.85);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y - 4, half * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
