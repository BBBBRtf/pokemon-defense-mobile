import { ELEMENTS, UNITS } from '../data/w3x_data.js';
import { assets, getSpriteKeyForUnit } from './assets.js';

// Exact 16:9 logical world coordinate space aligned pixel-for-pixel with assets/bg/bg_lane.jpg & bg_plaza.jpg!
export const LANE_W = 1280;
export const LANE_H = 720;

export const ZONES = {
  // Inner playable stone-walled arena bounds matching bg_lane.jpg perspective
  wallLeft: 345,
  wallRight: 935,
  battleLeft: 300,
  battleRight: 980,
  // Upper Wild Pen (qo)
  wildTop: 112,
  wildBottom: 326,
  // Real wooden log fence & crimson Leak Line (Pr)
  fenceY: 364,
  // Lower Battle Defense Arena (so)
  battleTop: 398,
  battleBottom: 642,
  // Enemy Spawn Gateway (Hr)
  enemySpawnTop: 586,
  enemySpawnBottom: 644,
  // Right Berry Forest strip
  forestLeft: 1025,
  forestRight: 1215,
  // Exact positions of the two real painted stone pedestals in bg_lane.jpg
  totems: [
    { x: 496, y: 248 },
    { x: 782, y: 248 },
  ],
  // 6 real bronze wall torch locations in bg_lane.jpg for animated flickering light overlays
  torches: [
    { x: 378, y: 124 }, { x: 902, y: 124 },
    { x: 344, y: 256 }, { x: 936, y: 256 },
    { x: 286, y: 492 }, { x: 992, y: 492 },
  ],
};

// Exact positions of the 7 real empty stone pedestals in bg_plaza.jpg Trade Pavilion
export const PLAZA_PEDESTALS = [
  { x: 892, y: 204 }, { x: 1006, y: 204 },
  { x: 908, y: 286 }, { x: 1028, y: 286 },
  { x: 926, y: 376 }, { x: 1054, y: 376 },
  { x: 1022, y: 468 },
];

export const PLAYER_COLORS = [
  '#e63946', '#3a86ff', '#2ec4b6', '#9b5de5', '#f4d35e',
  '#f77f00', '#52b788', '#ff70a6', '#adb5bd', '#72efdd',
];

export class GameRenderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mmCanvas = minimapCanvas;
    this.mmCtx = minimapCanvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.scaleX = 1;
    this.scaleY = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.isPortrait = false;
    this.time = 0;
    this.shake = 0;

    // Ambient drifting golden ember sparks for atmospheric depth
    this.embers = Array.from({ length: 24 }, () => ({
      x: Math.random() * LANE_W,
      y: Math.random() * LANE_H,
      vx: (Math.random() - 0.5) * 14,
      vy: -10 - Math.random() * 18,
      r: 1.2 + Math.random() * 2,
      a: 0.25 + Math.random() * 0.45,
    }));

    this.resize();
  }

  triggerShake(amount = 6) {
    this.shake = Math.max(this.shake, amount);
  }

  resize(camMode = 'lane') {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const rw = Math.max(1, rect.width);
    const rh = Math.max(1, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(rw * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(rh * this.dpr));

    const aspect = rw / rh;
    this.isPortrait = aspect < 1.15;

    if (this.isPortrait && camMode === 'lane') {
      // Portrait Mobile Arena Framing:
      // Fit the playable stone-walled arena (x=280..1000, width=720) edge-to-edge across phone width,
      // and expand Y smoothly to fill portrait stage height (zero black bars!) while sprites stay 1:1 crisp!
      this.scaleX = rw / 720;
      const targetScaleY = rh / 685;
      this.scaleY = Math.max(this.scaleX, Math.min(this.scaleX * 1.55, targetScaleY));
      this.offsetX = rw * 0.5 - 640 * this.scaleX;
      this.offsetY = rh * 0.5 - 368 * this.scaleY;
    } else if (this.isPortrait && camMode === 'plaza') {
      const s = Math.min(rw / 980, rh / 660);
      this.scaleX = s;
      this.scaleY = Math.min(s * 1.25, rh / 660);
      this.offsetX = rw * 0.5 - 620 * this.scaleX;
      this.offsetY = rh * 0.5 - 360 * this.scaleY;
    } else {
      // Landscape / Desktop: uniform 16:9 widescreen framing
      const sx = rw / LANE_W;
      const sy = rh / LANE_H;
      const s = Math.max(sx, sy) > Math.min(sx, sy) * 1.22 ? Math.min(sx, sy) : Math.max(sx, sy);
      this.scaleX = s;
      this.scaleY = s;
      this.offsetX = (rw - LANE_W * s) * 0.5;
      this.offsetY = (rh - LANE_H * s) * 0.5;
    }
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.offsetX) / this.scaleX,
      y: (clientY - rect.top - this.offsetY) / this.scaleY,
    };
  }

  worldToScreen(wx, wy) {
    return {
      x: this.offsetX + wx * this.scaleX,
      y: this.offsetY + wy * this.scaleY,
    };
  }

  render(sim, viewState, dt) {
    this.time += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 24);
    if (this._lastCamMode !== viewState.camMode) {
      this._lastCamMode = viewState.camMode;
      this.resize(viewState.camMode);
    }

    const ctx = this.ctx;
    const cw = this.canvas.width / this.dpr;
    const ch = this.canvas.height / this.dpr;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    ctx.fillStyle = '#090e15';
    ctx.fillRect(0, 0, cw, ch);

    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    ctx.translate(this.offsetX + sx, this.offsetY + sy);
    ctx.scale(this.scaleX, this.scaleY);

    if (viewState.camMode === 'plaza') {
      this._renderPlaza(ctx, sim);
    } else {
      this._renderLane(ctx, sim, viewState.viewLaneIdx, viewState);
    }

    // Subtle drifting atmosphere embers across entire scene
    this._drawEmbers(ctx, dt);

    ctx.restore();

    this._renderMinimap(sim, viewState);
  }

  _drawEmbers(ctx, dt) {
    ctx.save();
    for (const e of this.embers) {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.y < -10) { e.y = LANE_H + 10; e.x = Math.random() * LANE_W; }
      if (e.x < -10) e.x = LANE_W + 10;
      if (e.x > LANE_W + 10) e.x = -10;
      ctx.fillStyle = `rgba(255, 198, 102, ${e.a * (0.65 + Math.sin(this.time * 4 + e.x) * 0.35)})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderLane(ctx, sim, laneIdx, viewState) {
    const player = sim.players[laneIdx];

    // 1. REAL PAINTED 3D SUNKEN RUINS BATTLEFIELD BACKDROP!
    const bgImg = assets.getBg('lane');
    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, LANE_W, LANE_H);
    } else {
      ctx.fillStyle = '#142019';
      ctx.fillRect(0, 0, LANE_W, LANE_H);
    }

    // 2. Animated warm flickering torchlight pools on the 6 real wall torches!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < ZONES.torches.length; i++) {
      const t = ZONES.torches[i];
      const flick = 0.85 + Math.sin(this.time * 12 + i * 2.3) * 0.15;
      const g = ctx.createRadialGradient(t.x, t.y, 4, t.x, t.y, 68 * flick);
      g.addColorStop(0, 'rgba(255, 175, 70, 0.24)');
      g.addColorStop(0.5, 'rgba(255, 110, 25, 0.08)');
      g.addColorStop(1, 'rgba(255, 80, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 68 * flick, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. Subtle placement zone highlight ONLY while actively dragging a unit (zero ugly radar gridlines!)
    if (viewState.draggingUid && sim.phase === 'prep') {
      ctx.save();
      ctx.strokeStyle = 'rgba(242, 207, 124, 0.48)';
      ctx.fillStyle = 'rgba(242, 207, 124, 0.06)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.fillRect(ZONES.battleLeft, ZONES.battleTop, ZONES.battleRight - ZONES.battleLeft, ZONES.battleBottom - ZONES.battleTop);
      ctx.strokeRect(ZONES.battleLeft, ZONES.battleTop, ZONES.battleRight - ZONES.battleLeft, ZONES.battleBottom - ZONES.battleTop);
      ctx.restore();
    }

    // 4. Glowing Crimson Defense Line along the real wooden fence threshold (Pr)
    this._drawDefenseWarningLine(ctx, sim.phase === 'battle');

    // 5. Elemental Rune Halos floating cleanly on the 2 real painted Stone Pedestals
    for (let i = 0; i < 2; i++) {
      this._drawFinderRuneOverlay(ctx, ZONES.totems[i].x, ZONES.totems[i].y, player.finders[i], i + 1);
    }

    // 6. Real Dark-Fantasy Lumberjack Berry Harvesters working in the right painted forest!
    this._drawHarvesters(ctx, player);

    // 7. Depth-sorted Wild Monsters in the Upper Wild Pen (REAL 3D SPRITES!)
    const sortedWilds = [...player.wilds].sort((a, b) => a.y - b.y);
    for (const w of sortedWilds) {
      const isSelected = viewState.selectedWildId === w.uid;
      this._drawMonsterSprite(ctx, w, 'wild', isSelected, false);
    }

    // 8. Depth-sorted Battle Area Armies (REAL 3D SPRITES!)
    if (sim.phase === 'prep') {
      const sortedOwned = [...player.owned].sort((a, b) => a.y - b.y);
      for (const u of sortedOwned) {
        const isSel = viewState.selectedOwnedId === u.uid;
        const isDrag = viewState.draggingUid === u.uid;
        const nextId = UNITS[u.typeId]?.next?.[0];
        const canEvolve = Boolean(laneIdx === 0 && nextId && UNITS[nextId] && player.gold >= UNITS[nextId].cost);
        this._drawMonsterSprite(ctx, u, 'ally', isSel, isDrag, canEvolve);
      }
    } else {
      const actors = [
        ...player.clones.map(u => ({ u, side: 'ally' })),
        ...player.enemies.map(u => ({ u, side: 'enemy' })),
      ].sort((a, b) => a.u.y - b.u.y);
      for (const item of actors) {
        this._drawMonsterSprite(ctx, item.u, item.side, false, false);
      }
    }

    // 9. High-Impact Combat Projectiles, Spell Bursts & Floating Damage Numbers
    this._drawVfx(ctx, player);

    // 10. Hidden Metallic Capture Orb (Pokeball Hunt) if hiding in this lane
    if (sim.pokeball && sim.pokeball.active && sim.pokeball.zone === `lane_${laneIdx}`) {
      this._drawHiddenPokeball(ctx, sim.pokeball.x, sim.pokeball.y, sim.pokeball.revealed);
    }

    // 11. Eliminated overlay
    if (player.dead) {
      ctx.fillStyle = 'rgba(6, 9, 13, 0.62)';
      ctx.fillRect(0, 0, LANE_W, LANE_H);
      ctx.fillStyle = '#ff6b6b';
      ctx.font = '800 34px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('防线崩溃 · 已淘汰 (DEAD)', LANE_W * 0.5, LANE_H * 0.52);
    }
  }

  _drawDefenseWarningLine(ctx, inBattle) {
    const y = ZONES.fenceY + 14;
    const alpha = inBattle ? 0.62 + Math.sin(this.time * 7) * 0.28 : 0.3;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 72, 72, ${alpha})`;
    ctx.lineWidth = inBattle ? 3.5 : 2;
    ctx.shadowColor = '#ff3838';
    ctx.shadowBlur = inBattle ? 16 : 6;
    ctx.beginPath();
    ctx.moveTo(ZONES.wallLeft, y);
    ctx.lineTo(ZONES.wallRight, y);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Compact forged crimson-gold warning plaque centered on fence
    const cx = LANE_W * 0.5;
    ctx.fillStyle = 'rgba(24, 9, 11, 0.88)';
    ctx.fillRect(cx - 58, y - 13, 116, 20);
    ctx.strokeStyle = inBattle ? '#ff6b6b' : 'rgba(198, 100, 90, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cx - 58, y - 13, 116, 20);
    ctx.fillStyle = '#ffb3b3';
    ctx.font = '800 11px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ 漏怪 -1 命 ⚠', cx, y + 1);
    ctx.restore();
  }

  _drawFinderRuneOverlay(ctx, x, y, elKey, idx) {
    const el = elKey === 'random'
      ? { zh: '随机', color: '#c8d6e5', icon: '✦' }
      : (ELEMENTS[elKey] || { zh: '随机', color: '#c8d6e5', icon: '✦' });

    ctx.save();
    const pulse = 0.6 + Math.sin(this.time * 3.5 + idx) * 0.25;
    // Glowing arcane orb floating above real stone pedestal
    const g = ctx.createRadialGradient(x, y - 14, 2, x, y - 14, 24);
    g.addColorStop(0, el.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55 * pulse;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y - 14, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = el.color;
    ctx.shadowColor = el.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(x, y - 14, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Crisp floating label pill below stone pedestal
    const txt = `搜寻${idx}: ${el.zh}`;
    ctx.font = '700 10px "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(txt).width + 12;
    ctx.fillStyle = 'rgba(10, 15, 22, 0.85)';
    ctx.fillRect(x - tw * 0.5, y + 16, tw, 15);
    ctx.strokeStyle = el.color;
    ctx.lineWidth = 1;
    ctx.strokeRect(x - tw * 0.5, y + 16, tw, 15);
    ctx.fillStyle = '#eef4fc';
    ctx.textAlign = 'center';
    ctx.fillText(txt, x, y + 27);
    ctx.restore();
  }

  _drawHarvesters(ctx, player) {
    if (player.harvesters <= 0) return;
    const img = assets.getSprite('harvester');
    for (let i = 0; i < player.harvesters; i++) {
      const hx = 1065 + (i % 2) * 58 + Math.sin(this.time * 2.5 + i) * 6;
      const hy = 270 + Math.floor(i / 2) * 105;
      const chop = Math.sin(this.time * 7 + i * 1.5) * 0.14;

      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.ellipse(hx, hy + 20, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      const aspectFixY = this.scaleX / Math.max(0.01, this.scaleY);
      ctx.translate(hx, hy);
      ctx.scale(1, aspectFixY);
      ctx.rotate(chop);
      if (img) {
        ctx.drawImage(img, -28, -32, 56, 56);
      }
      ctx.restore();

      if (i === 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(10, 22, 16, 0.86)';
        ctx.fillRect(hx - 36, hy - 44, 72, 16);
        ctx.strokeStyle = '#52d68a';
        ctx.strokeRect(hx - 36, hy - 44, 72, 16);
        ctx.fillStyle = '#8ff5bd';
        ctx.font = '800 10px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`采果工 ×${player.harvesters}`, hx, hy - 32);
        ctx.restore();
      }
    }
  }

  _drawMonsterSprite(ctx, u, side, isSelected, isDragging, canEvolve = false) {
    const def = UNITS[u.typeId];
    if (!def) return;
    const spKey = getSpriteKeyForUnit(def);
    const img = assets.getSprite(spKey);
    const atkEl = ELEMENTS[def.atk] || ELEMENTS.normal;

    // Generous, authentic game-scale sizing: Lv1 ~50px, Evolved Lv36-100 ~66-82px, Legendaries ~84-96px!
    const lvlScale = 0.86 + Math.min(0.55, Math.log10(Math.max(1, def.lvl)) * 0.27) + (def.legendary ? 0.24 : 0);
    const baseSize = side === 'wild' ? 54 : 60;
    const size = Math.round(baseSize * lvlScale);
    const half = size * 0.5;

    // Kinetic combat physics: attack dash-lunge + impact knockback + rhythmic walk hop & tilt!
    const lungeX = u.lungeX || 0;
    const lungeY = u.lungeY || 0;
    const knockX = u.knockX || 0;
    const knockY = u.knockY || 0;
    const walkHop = u.isMoving ? Math.abs(Math.sin(u.walkPhase || 0)) * -6.5 : 0;
    const walkTilt = u.isMoving ? Math.sin(u.walkPhase || 0) * 0.09 : 0;

    const x = u.x + lungeX + knockX;
    const y = u.y + lungeY + knockY + (isDragging ? -10 : 0);
    // Subtle organic breathing + cast energy squash-stretch!
    const castStretch = (u.castAnim || 0) > 0 ? 1.12 : 1.0;
    const breath = (1 + Math.sin(this.time * 4.2 + u.animSeed) * 0.028) * castStretch;

    ctx.save();

    // 1. Aura tactical ring on ground for aura units
    if (side !== 'wild' && (def.traits.includes('aura_atk') || def.traits.includes('aura_def'))) {
      ctx.strokeStyle = def.traits.includes('aura_atk') ? 'rgba(247, 209, 84, 0.24)' : 'rgba(130, 200, 240, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.ellipse(x, y + half * 0.42, 76, 46, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2. Deep grounded soft drop shadow (stays anchored near ground even while hopping!)
    const shGrad = ctx.createRadialGradient(x, y + half * 0.42, 2, x, y + half * 0.42, half * 0.72);
    shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(x, y + half * 0.42, half * 0.72, half * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Classic Warcraft III Selection / Team Ring underfoot
    let ringColor = 'rgba(72, 202, 228, 0.78)';
    if (side === 'ally') ringColor = 'rgba(66, 165, 255, 0.85)';
    if (side === 'enemy') ringColor = 'rgba(242, 68, 68, 0.88)';
    if (def.legendary && side === 'wild') ringColor = 'rgba(216, 148, 255, 0.95)';

    ctx.strokeStyle = isSelected ? '#ffe082' : ringColor;
    ctx.lineWidth = isSelected ? 2.6 : (def.legendary ? 2.2 : 1.6);
    if (isSelected || def.legendary) {
      ctx.shadowColor = isSelected ? '#ffd98a' : ringColor;
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.ellipse(x, y + half * 0.38, half * 0.58, half * 0.27, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 4. REAL 3D DARK-FANTASY MONSTER SPRITE WITH DYNAMIC FACING, HOP, TILT, LUNGE & HIT FLASH!
    // Compensate Y-aspect ratio in portrait zoom so EVERY 3D sprite renders 1:1 unstretched!
    const aspectFixY = this.scaleX / Math.max(0.01, this.scaleY);
    ctx.save();
    ctx.translate(x, y - half * 0.08 + walkHop);
    ctx.rotate(walkTilt);
    const facing = u.facing ?? (side === 'enemy' ? 1 : -1);
    const flipX = facing > 0 ? -1 : 1;
    ctx.scale(flipX * (2 - breath), breath * aspectFixY);
    if (u.hitFlash > 0) {
      ctx.filter = 'brightness(2.4) contrast(1.2)';
    } else if (u.slowTimer > 0) {
      ctx.filter = 'hue-rotate(15deg) saturate(1.25) brightness(0.95)';
    }
    if (img) {
      ctx.drawImage(img, -half, -half, size, size);
    } else {
      ctx.fillStyle = atkEl.color;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Pulsing Golden "Evolvable ▲" Chevron on Owned Units during Prep (double-tap to fast-evolve!)
    if (canEvolve && side === 'ally') {
      const cy = y - half * 0.95 - 12 + Math.sin(this.time * 7 + u.animSeed) * 2.5;
      ctx.fillStyle = '#ffd966';
      ctx.shadowColor = '#ffaa00';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(x, cy - 6);
      ctx.lineTo(x + 6, cy + 2);
      ctx.lineTo(x + 2.5, cy + 2);
      ctx.lineTo(x + 2.5, cy + 6);
      ctx.lineTo(x - 2.5, cy + 6);
      ctx.lineTo(x - 2.5, cy + 2);
      ctx.lineTo(x - 6, cy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Stun halo
    if (u.stunTimer > 0) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y - half * 0.88, 12, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. Crisp Warcraft III HP Bar
    if (side !== 'wild' || isSelected || def.legendary) {
      const bw = Math.max(34, Math.min(62, size * 0.72));
      const bh = 4.5;
      const bx = x - bw * 0.5;
      const by = y - half * 0.92 - 6 + walkHop;
      const pct = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
      ctx.fillStyle = 'rgba(5, 8, 12, 0.88)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = side === 'enemy' ? '#e63946' : (side === 'wild' ? '#48cae4' : '#44d685');
      ctx.fillRect(bx, by, bw * pct, bh);
    }

    // 6. Clean Compact Name / Level Tag
    const showName = side === 'wild' || isSelected || def.legendary || side === 'ally';
    if (showName) {
      const label = side === 'wild'
        ? (def.legendary ? `★${def.name} ${def.catchCost}G` : def.name)
        : `${def.name}${def.lvl > 1 ? `·${def.lvl}` : ''}`;
      ctx.font = def.legendary ? '800 11px "Microsoft YaHei", sans-serif' : '700 10px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(label).width + 8;
      const ly = y + half * 0.56 + 10;
      ctx.fillStyle = 'rgba(7, 11, 16, 0.78)';
      ctx.fillRect(x - tw * 0.5, ly - 10, tw, 13);
      ctx.fillStyle = def.legendary ? '#ffd98a' : (side === 'enemy' ? '#ffb3b3' : '#e6eef8');
      ctx.textAlign = 'center';
      ctx.fillText(label, x, ly);
    }

    ctx.restore();
  }

  _drawVfx(ctx, player) {
    // Elemental Projectiles (Fireballs, Lightning Bolts, Hydro Blasts, Shadow Orbs)
    for (const p of player.projectiles) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = (p.radius || 4.5) * 1.1;
      ctx.lineCap = 'round';
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, (p.radius || 4.5) * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Ring bursts, Slash Arcs, Forked Chain Lightning, Evolution Pillars, Pokeball Throw Arcs & Sparks!
    for (const fx of player.vfx) {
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
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, 1 - t);
      if (fx.kind === 'ring') {
        const curR = fx.r * (0.2 + t * 0.9);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = (fx.lineWidth || 3) * (1 - t * 0.4);
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, curR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = fx.color;
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.22);
        ctx.fill();
      } else if (fx.kind === 'slash') {
        // Sharp melee claw/blade crescent arc
        ctx.translate(fx.x, fx.y);
        ctx.rotate(fx.angle);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 5 * (1 - t * 0.5);
        ctx.lineCap = 'round';
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(0, 0, fx.r * (0.8 + t * 0.35), -1.05, 1.05);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.arc(0, 0, fx.r * (0.8 + t * 0.35), -0.8, 0.8);
        ctx.stroke();
      } else if (fx.kind === 'lightning') {
        // Jagged multi-segment forked lightning bolt!
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 3.2 * (1 - t * 0.4);
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(fx.x, fx.y);
        const segs = 6;
        for (let s = 1; s < segs; s++) {
          const frac = s / segs;
          const jx = fx.x + (fx.x2 - fx.x) * frac + (Math.random() - 0.5) * 18;
          const jy = fx.y + (fx.y2 - fx.y) * frac + (Math.random() - 0.5) * 18;
          ctx.lineTo(jx, jy);
        }
        ctx.lineTo(fx.x2, fx.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (fx.kind === 'pillar') {
        // Golden Evolution / Capture Light Column!
        const w = 38 * (1 - t * 0.4);
        const g = ctx.createLinearGradient(fx.x, fx.y + 12, fx.x, fx.y - 135);
        g.addColorStop(0, fx.color);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(fx.x - w * 0.5, fx.y - 135, w, 148);
      } else if (fx.kind === 'spark') {
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.r * (1 - t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'beam') {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 6 * (1 - t);
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(fx.x, fx.y);
        ctx.lineTo(fx.x2, fx.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2 * (1 - t);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Floating Damage & Event Callouts
    for (const ft of player.floatTexts) {
      const alpha = Math.min(1, ft.life / 0.45);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = ft.big ? '800 14px "Microsoft YaHei", sans-serif' : '700 12px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  _drawHiddenPokeball(ctx, x, y, revealed) {
    const pulse = 1 + Math.sin(this.time * 6) * 0.14;
    const orbImg = assets.getSprite('pokeball');

    ctx.save();
    // Crimson lock-on reticle
    ctx.strokeStyle = revealed ? '#ff5959' : 'rgba(255, 110, 110, 0.82)';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = '#ff3838';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(x, y, 28 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.ellipse(x, y + 18, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Real 3D Metallic Capture Orb sprite (1:1 aspect-safe on portrait!)
    const aspectFixY = this.scaleX / Math.max(0.01, this.scaleY);
    const bob = Math.sin(this.time * 4) * 3;
    if (orbImg) {
      ctx.save();
      ctx.translate(x, y + bob);
      ctx.scale(1, aspectFixY);
      ctx.drawImage(orbImg, -22, -22, 44, 44);
      ctx.restore();
    }

    // Floating tactical tag
    ctx.fillStyle = 'rgba(22, 9, 12, 0.92)';
    ctx.fillRect(x - 62, y - 48, 124, 20);
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x - 62, y - 48, 124, 20);
    ctx.fillStyle = '#ffe599';
    ctx.font = '800 11px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('发现精灵球 · 点击捕获', x, y - 34);
    ctx.restore();
  }

  _renderPlaza(ctx, sim) {
    // REAL PAINTED 3D CENTRAL PLAZA WITH "POKE MON" EMBLEM & 7-PEDESTAL TRADE PAVILION!
    const bgImg = assets.getBg('plaza');
    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, LANE_W, LANE_H);
    } else {
      ctx.fillStyle = '#181f28';
      ctx.fillRect(0, 0, LANE_W, LANE_H);
    }

    // Draw all 7 rotating Trade Zone monsters standing right on the 7 real carved pedestals!
    if (sim.config.trade && sim.tradeOffers.length === 7) {
      for (let i = 0; i < 7; i++) {
        const offer = sim.tradeOffers[i];
        const ped = PLAZA_PEDESTALS[i];
        const def = UNITS[offer.getId];
        if (!def) continue;
        this._drawMonsterSprite(ctx, {
          typeId: offer.getId,
          x: ped.x,
          y: ped.y - 16,
          hp: def.hp,
          maxHp: def.hp,
          animSeed: i * 1.3,
          hitFlash: 0,
        }, 'wild', false, false);
        // Clean "需: XXX" pill beneath pedestal
        const txt = `需:${offer.giveZh}`;
        ctx.font = '700 10px "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(txt).width + 10;
        ctx.fillStyle = 'rgba(9, 14, 21, 0.88)';
        ctx.fillRect(ped.x - tw * 0.5, ped.y + 18, tw, 15);
        ctx.strokeStyle = offer.isLegend ? '#ffd98a' : '#4a5a6e';
        ctx.lineWidth = 1;
        ctx.strokeRect(ped.x - tw * 0.5, ped.y + 18, tw, 15);
        ctx.fillStyle = offer.isLegend ? '#ffe082' : '#c8d6e8';
        ctx.textAlign = 'center';
        ctx.fillText(txt, ped.x, ped.y + 29);
      }
    }

    // Draw hidden metallic Pokéball if hiding in Plaza!
    if (sim.pokeball && sim.pokeball.active && sim.pokeball.zone === 'plaza') {
      this._drawHiddenPokeball(ctx, sim.pokeball.x, sim.pokeball.y, sim.pokeball.revealed);
    }
  }

  _renderMinimap(sim, viewState) {
    const ctx = this.mmCtx;
    const W = this.mmCanvas.width;
    const H = this.mmCanvas.height;

    ctx.fillStyle = '#0c141d';
    ctx.fillRect(0, 0, W, H);

    const laneW = 24;
    const laneH = 44;
    const gap = 4;
    const startX = 7;

    // Central plaza
    ctx.fillStyle = '#1b242e';
    ctx.fillRect(6, 54, W - 12, 44);
    ctx.fillStyle = '#294c34';
    ctx.beginPath();
    ctx.arc(W * 0.45, H * 0.5, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(130, 200, 145, 0.72)';
    ctx.font = '700 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POKE MON', W * 0.45, H * 0.5 + 3);

    // Right green Trade Pavilion
    ctx.fillStyle = '#1f5432';
    ctx.fillRect(W - 24, 57, 17, 38);
    ctx.strokeStyle = '#c69f4f';
    ctx.lineWidth = 1;
    ctx.strokeRect(W - 24, 57, 17, 38);

    // 10 lanes
    for (let i = 0; i < 10; i++) {
      const col = i % 5;
      const isTop = i < 5;
      const lx = startX + col * (laneW + gap);
      const ly = isTop ? 6 : H - laneH - 6;
      const p = sim.players[i];

      ctx.fillStyle = p.dead ? '#1a1e24' : '#1b3022';
      ctx.fillRect(lx, ly, laneW, laneH);
      ctx.strokeStyle = (viewState.camMode === 'lane' && viewState.viewLaneIdx === i) ? '#ffe082' : PLAYER_COLORS[i];
      ctx.lineWidth = (viewState.camMode === 'lane' && viewState.viewLaneIdx === i) ? 2 : 1;
      ctx.strokeRect(lx, ly, laneW, laneH);

      if (!p.dead) {
        ctx.fillStyle = PLAYER_COLORS[i];
        const allyUnits = sim.phase === 'battle' ? p.clones : p.owned;
        for (let k = 0; k < Math.min(20, allyUnits.length); k++) {
          const u = allyUnits[k];
          const dx = lx + ((u.x - ZONES.battleLeft) / (ZONES.battleRight - ZONES.battleLeft)) * (laneW - 4) + 2;
          const dy = ly + ((u.y - ZONES.wildTop) / (ZONES.battleBottom - ZONES.wildTop)) * (laneH - 4) + 2;
          ctx.fillRect(dx, dy, 2, 2);
        }
        ctx.fillStyle = '#ff4d4d';
        for (let k = 0; k < Math.min(20, p.enemies.length); k++) {
          const u = p.enemies[k];
          const dx = lx + ((u.x - ZONES.battleLeft) / (ZONES.battleRight - ZONES.battleLeft)) * (laneW - 4) + 2;
          const dy = ly + ((u.y - ZONES.wildTop) / (ZONES.battleBottom - ZONES.wildTop)) * (laneH - 4) + 2;
          ctx.fillRect(dx, dy, 2, 2);
        }
      }
    }

    if (viewState.camMode === 'plaza') {
      ctx.strokeStyle = '#ffe082';
      ctx.lineWidth = 2;
      ctx.strokeRect(6, 54, W - 12, 44);
    }

    if (sim.pokeball && sim.pokeball.active) {
      const pt = this.getPokeballMinimapPos(sim.pokeball);
      const r = 4 + Math.sin(this.time * 7) * 2.5;
      ctx.strokeStyle = '#ff4d4d';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffe082';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  getPokeballMinimapPos(pb) {
    const W = this.mmCanvas.width;
    const H = this.mmCanvas.height;
    if (pb.zone === 'plaza') {
      return {
        x: 8 + (pb.x / LANE_W) * (W - 16),
        y: 56 + (pb.y / LANE_H) * 40,
      };
    }
    const idx = parseInt(pb.zone.replace('lane_', ''), 10) || 0;
    const col = idx % 5;
    const isTop = idx < 5;
    const lx = 7 + col * 28;
    const ly = isTop ? 6 : H - 50;
    return { x: lx + 12, y: ly + 22 };
  }

  minimapClickToTarget(mx, my) {
    if (my >= 52 && my <= 100) return { camMode: 'plaza' };
    const col = Math.max(0, Math.min(4, Math.floor((mx - 5) / 28)));
    const isTop = my < 52;
    return { camMode: 'lane', viewLaneIdx: isTop ? col : 5 + col };
  }
}
