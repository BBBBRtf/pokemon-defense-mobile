import { ELEMENTS, ROW_INFO, UNITS } from '../data/creatures.js';
import { assets, getSpriteKeyForUnit } from './assets.js';
import {
  drawGroundDecals,
  drawProjectiles,
  drawForegroundVfx,
  drawUnitStatusOverlays,
} from './vfx.js';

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

    // 3. Interactive 3-Row Tactical Formation Guide + Attack/Skill Range Ring when selecting or dragging a unit in Prep!
    if (sim.phase === 'prep' && laneIdx === 0 && (viewState.draggingUid || viewState.selectedOwnedId)) {
      const activeUid = viewState.draggingUid || viewState.selectedOwnedId;
      const activeUnit = player.owned.find(o => o.uid === activeUid);
      const activeDef = activeUnit ? UNITS[activeUnit.typeId] : null;
      if (activeUnit && activeDef) {
        this._drawFormationGuidance(ctx, activeUnit, activeDef, Boolean(viewState.draggingUid));
      }
    }

    // 4. Glowing Crimson Defense Line along the real wooden fence threshold (Pr)
    this._drawDefenseWarningLine(ctx, sim.phase === 'battle');

    // 5. Elemental Rune Halos floating cleanly on the 2 real painted Stone Pedestals
    for (let i = 0; i < 2; i++) {
      this._drawFinderRuneOverlay(ctx, ZONES.totems[i].x, ZONES.totems[i].y, player.finders[i], i + 1);
    }

    // 6. Real Dark-Fantasy Lumberjack Berry Harvesters working in the right painted forest!
    this._drawHarvesters(ctx, player);

    // 6b. Ground Elemental Decals (scorch marks, lava pools, frost patches, cast sigils, vortices, cracks!)
    drawGroundDecals(ctx, player.vfx, this.time);

    // 7. Depth-sorted Wild Monsters in the Upper Wild Pen (REAL 3D SPRITES!)
    const sortedWilds = [...player.wilds].sort((a, b) => a.y - b.y);
    for (const w of sortedWilds) {
      const isSelected = viewState.selectedWildId === w.uid;
      this._drawMonsterSprite(ctx, w, 'wild', isSelected, false);
    }

    // 8. Depth-sorted Battle Area Armies (ANIMATED 2D MESH RIGS!)
    if (sim.phase === 'prep') {
      const sortedOwned = [...player.owned].sort((a, b) => a.y - b.y);
      for (const u of sortedOwned) {
        const isSel = viewState.selectedOwnedId === u.uid;
        const isDrag = viewState.draggingUid === u.uid;
        const uDef = UNITS[u.typeId];
        const nextId = uDef?.next?.[0];
        const canEvolve = Boolean(laneIdx === 0 && nextId && UNITS[nextId] && player.gold >= UNITS[nextId].cost);
        const canMega = Boolean(laneIdx === 0 && uDef?.isMaxNormal && uDef.megaId && UNITS[uDef.megaId] && player.gold >= UNITS[uDef.megaId].cost);
        this._drawMonsterSprite(ctx, u, 'ally', isSel, isDrag, canEvolve, canMega);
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

    // 10. Hidden Relic Soul Orb if hiding in this lane
    if (sim.relicOrb && sim.relicOrb.active && sim.relicOrb.zone === `lane_${laneIdx}`) {
      this._drawHiddenRelicOrb(ctx, sim.relicOrb.x, sim.relicOrb.y, sim.relicOrb.revealed);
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

  _drawFormationGuidance(ctx, unit, def, isDragging) {
    const recRow = def.row || 'mid';
    const bands = [
      { key: 'back',  y1: 398, y2: 452, label: '🏹 后排：远程输出 / 治疗辅助', color: '192, 132, 252' },
      { key: 'mid',   y1: 454, y2: 508, label: '⚔ 中排：群攻雷网 / 刺客 / 光环', color: '251, 191, 36' },
      { key: 'front', y1: 510, y2: 576, label: '🛡️ 前排：重甲肉盾 / 反冻冰凰 / 自爆', color: '96, 165, 250' },
    ];
    ctx.save();
    for (const b of bands) {
      const isRec = b.key === recRow;
      if (!isDragging && !isRec) continue;
      ctx.fillStyle = `rgba(${b.color}, ${isRec ? 0.14 : 0.04})`;
      ctx.strokeStyle = `rgba(${b.color}, ${isRec ? 0.65 : 0.22})`;
      ctx.lineWidth = isRec ? 2 : 1;
      ctx.setLineDash(isRec ? [8, 5] : [4, 6]);
      ctx.fillRect(ZONES.battleLeft + 4, b.y1, ZONES.battleRight - ZONES.battleLeft - 8, b.y2 - b.y1);
      ctx.strokeRect(ZONES.battleLeft + 4, b.y1, ZONES.battleRight - ZONES.battleLeft - 8, b.y2 - b.y1);
      ctx.setLineDash([]);
      if (isRec) {
        ctx.font = '800 11px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = `rgba(${b.color}, 0.95)`;
        ctx.fillText(`★ ${b.label}`, ZONES.battleLeft + 14, b.y1 + 16);
      }
    }

    // Attack Range Circle around selected/dragged monster!
    const atkR = Math.max(34, Math.min(208, def.range * 0.34));
    ctx.strokeStyle = 'rgba(114, 239, 221, 0.52)';
    ctx.fillStyle = 'rgba(114, 239, 221, 0.05)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(unit.x, unit.y, atkR, atkR * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Skill AoE / Aura Radius Ring for Tesla Spray, Aura Buffers, Self-Destruct, Counter-Freeze!
    const specialR = def.skillId === 'tesla_spray' ? 148
      : (def.traits.includes('aura_atk') || def.traits.includes('aura_def')) ? 130
      : def.traits.includes('explode') ? 116
      : (def.skillId === 'phoenix_freeze' || def.skillId === 'counter_freeze') ? 105
      : 0;
    if (specialR > 0) {
      ctx.strokeStyle = 'rgba(255, 225, 77, 0.65)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.ellipse(unit.x, unit.y, specialR, specialR * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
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
    const img = assets.getSprite('harvester_golem');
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

  // Procedural 2D Skeletal/Mesh Deformation Engine — brings ALL 60 sprites vividly to life at 60 FPS!
  _drawAnimatedCreatureMesh(ctx, img, size, animStyle, t, seed, isMoving, walkPhase, isFrozen, attackSwing) {
    const half = size * 0.5;
    const iw = img.naturalWidth || 220;
    const ih = img.naturalHeight || 220;

    if (isFrozen) {
      ctx.drawImage(img, -half, -half, size, size);
      return;
    }

    // 1. WINGED: Real 3-piece articulated wing-flapping rig (Left Wing + Right Wing + Soaring Body)!
    if (animStyle === 'winged') {
      const flapSpeed = isMoving ? 10.5 : (attackSwing > 0 ? 14.0 : 6.0);
      const flapAmp = isMoving ? 0.34 : (attackSwing > 0 ? 0.42 : 0.25);
      const flapPhase = t * flapSpeed + seed;
      const flapAng = Math.sin(flapPhase) * flapAmp;
      const wingScaleY = 1 - Math.abs(flapAng) * 0.24;
      const bodyLift = Math.sin(flapPhase - 0.65) * (size * 0.04);

      // Left wing (pivoted at left shoulder joint)
      ctx.save();
      ctx.translate(-size * 0.14, -size * 0.02 + bodyLift * 0.4);
      ctx.rotate(flapAng);
      ctx.scale(1, wingScaleY);
      ctx.drawImage(img, 0, 0, iw * 0.375, ih, -size * 0.36, -size * 0.48, size * 0.375, size);
      ctx.restore();

      // Right wing (pivoted symmetrically at right shoulder joint)
      ctx.save();
      ctx.translate(size * 0.14, -size * 0.02 + bodyLift * 0.4);
      ctx.rotate(-flapAng);
      ctx.scale(1, wingScaleY);
      ctx.drawImage(img, iw * 0.625, 0, iw * 0.375, ih, -size * 0.015, -size * 0.48, size * 0.375, size);
      ctx.restore();

      // Center torso & head (drawn on top with slight downstroke lift, seamlessly covering shoulder joints!)
      ctx.drawImage(img, iw * 0.34, 0, iw * 0.32, ih, -size * 0.16, -half + bodyLift, size * 0.32, size);
      return;
    }

    // 2. FLAME_FLOAT: 6-slice living ribbon wave (fire spirits writhe like real flames, ghosts & robes flutter!)
    if (animStyle === 'flame_float') {
      const strips = 6;
      const sh = ih / strips;
      const dh = size / strips;
      const speed = isMoving ? 9.5 : 7.0;
      for (let i = 0; i < strips; i++) {
        const uFrac = i / (strips - 1);
        const edgeWeight = 0.45 + Math.abs(uFrac - 0.42) * 1.45;
        const waveX = Math.sin(t * speed + seed - uFrac * 3.2) * (size * 0.058) * edgeWeight;
        const wScale = 1 + Math.sin(t * (speed + 1.4) + seed + i * 0.85) * 0.055;
        const dw = size * wScale;
        ctx.drawImage(img, 0, i * sh, iw, sh + 0.5, -dw * 0.5 + waveX, -half + i * dh, dw, dh + 1.1);
      }
      return;
    }

    // 3. SERPENT: 6-slice traveling S-curve spine slither!
    if (animStyle === 'serpent') {
      const strips = 6;
      const sh = ih / strips;
      const dh = size / strips;
      const speed = isMoving ? 9.2 : 5.6;
      const amp = (isMoving ? 0.088 : 0.056) * size;
      for (let i = 0; i < strips; i++) {
        const waveX = Math.sin(t * speed + seed + i * 0.82) * amp;
        const wScale = 1 + Math.cos(t * speed + seed + i * 0.6) * 0.03;
        const dw = size * wScale;
        ctx.drawImage(img, 0, i * sh, iw, sh + 0.5, -dw * 0.5 + waveX, -half + i * dh, dw, dh + 1.1);
      }
      return;
    }

    // 4. MECH_FLOAT: Levitating magnetic/arcane gyration + core pulse!
    if (animStyle === 'mech_float') {
      const gyrate = Math.sin(t * 3.2 + seed) * 0.14;
      const pulse = 1 + Math.sin(t * 7.6 + seed) * 0.048;
      ctx.save();
      ctx.rotate(gyrate);
      ctx.scale(pulse, 2 - pulse);
      ctx.drawImage(img, -half, -half, size, size);
      ctx.restore();
      return;
    }

    // 5. HEAVY: Rooted legs + heavy breathing upper torso & menacing shoulder sway!
    if (animStyle === 'heavy') {
      const breath = Math.sin(t * 3.4 + seed);
      const sway = Math.sin(t * 2.1 + seed) * 0.068;
      // Lower legs anchored firmly to ground
      ctx.drawImage(img, 0, ih * 0.65, iw, ih * 0.35, -half, -half + size * 0.65, size, size * 0.35);
      // Upper chest/head/arms breathing and rocking over waist pivot
      ctx.save();
      ctx.translate(0, size * 0.17 + breath * size * 0.025);
      ctx.rotate(sway);
      const sy = 1 + breath * 0.055;
      ctx.scale(1 - breath * 0.03, sy);
      ctx.drawImage(img, 0, 0, iw, ih * 0.70, -half, -size * 0.67, size, size * 0.70);
      ctx.restore();
      return;
    }

    // 6. AGILE: Crisp martial/assassin stance bobbing + upper torso lean!
    if (animStyle === 'agile') {
      const stance = Math.sin(t * 6.4 + seed);
      const lean = Math.sin(t * 3.2 + seed) * 0.10;
      ctx.drawImage(img, 0, ih * 0.64, iw, ih * 0.36, -half, -half + size * 0.64, size, size * 0.36);
      ctx.save();
      ctx.translate(0, size * 0.16 + Math.abs(stance) * -size * 0.04);
      ctx.rotate(lean);
      ctx.drawImage(img, 0, 0, iw, ih * 0.69, -half, -size * 0.66, size, size * 0.69);
      ctx.restore();
      return;
    }

    // 7. QUADRUPED (Default): Grounded paws + chest heave + swaying head/tail!
    if (isMoving) {
      // Lively bounding gallop stretch & squash!
      const gallop = Math.sin(walkPhase);
      ctx.save();
      ctx.scale(1 + gallop * 0.08, 1 - gallop * 0.07);
      ctx.drawImage(img, -half, -half, size, size);
      ctx.restore();
      return;
    }
    const breath = Math.sin(t * 4.4 + seed);
    const sway = Math.sin(t * 2.5 + seed) * (size * 0.032);
    // Paws planted on earth
    ctx.drawImage(img, 0, ih * 0.72, iw, ih * 0.28, -half, -half + size * 0.72, size, size * 0.28);
    // Mid torso & tail with breathing swell + lateral sway
    ctx.drawImage(
      img,
      0, ih * 0.35, iw, ih * 0.41,
      -half + sway * 0.5, -half + size * 0.35 + breath * size * 0.022,
      size * (1 + breath * 0.035), size * 0.41
    );
    // Upper head / ears / tail tips nodding & swaying with smooth phase lag
    const headBob = Math.sin(t * 4.4 + seed - 0.55) * (size * 0.03);
    ctx.drawImage(
      img,
      0, 0, iw, ih * 0.39,
      -half + sway, -half + headBob,
      size, size * 0.39
    );
  }

  // Lightweight deterministic elemental life particles & MEGA orbiting crystals (zero allocations!)
  _drawAmbientLifeParticles(ctx, x, y, half, def, u, isBehind) {
    const t = this.time;
    const seed = u.animSeed || 0;

    // 1. MEGA Evolution Orbiting Prismatic Starlight Gems (3D orbit passing behind & in front!)
    if (def.isMega) {
      const palette = ['#ffe066', '#e879f9', '#38bdf8'];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const ang = t * 2.9 + seed + (i * Math.PI * 2) / 3;
        const depth = Math.sin(ang); // < 0 behind sprite, >= 0 in front!
        if ((isBehind && depth >= 0) || (!isBehind && depth < 0)) continue;
        const ox = x + Math.cos(ang) * (half * 0.92);
        const oy = y - half * 0.08 + depth * (half * 0.34) + Math.sin(t * 5 + i) * 3;
        const r = 4.2 + (depth + 1) * 1.3;
        ctx.fillStyle = palette[i];
        ctx.beginPath();
        ctx.moveTo(ox, oy - r * 1.4);
        ctx.lineTo(ox + r, oy);
        ctx.lineTo(ox, oy + r * 1.4);
        ctx.lineTo(ox - r, oy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ox, oy, r * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (isBehind) return;

    // 2. Ambient Elemental Life Motes (keeps every creature visibly energized & alive!)
    const school = def.school || def.atk || 'normal';
    const count = def.isMega ? 4 : (def.passiveTier >= 1 ? 3 : 2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (school === 'fire' || school === 'dragon') {
      for (let i = 0; i < count; i++) {
        const cyc = (t * 1.25 + seed * 0.37 + i * (1 / count)) % 1;
        const px = x + Math.sin(t * 5.2 + i * 2.4 + seed) * (half * 0.48);
        const py = y + half * 0.28 - cyc * (half * 1.25);
        const r = (2.4 + (def.passiveTier || 0) * 0.65) * (1 - cyc * 0.6);
        ctx.fillStyle = cyc < 0.45 ? 'rgba(255, 232, 130, 0.92)' : 'rgba(255, 95, 30, 0.78)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (school === 'lightning') {
      // Live crackling micro-arcs around electric creatures & magnetic coils!
      if (Math.sin(t * 11 + seed) > -0.25) {
        const ang = (t * 3.8 + seed) % (Math.PI * 2);
        const ax = x + Math.cos(ang) * half * 0.62;
        const ay = y - half * 0.1 + Math.sin(ang) * half * 0.45;
        ctx.strokeStyle = def.isMega ? '#7dd3fc' : '#ffe14d';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ax - 7, ay - 4);
        ctx.lineTo(ax + 1, ay - 1);
        ctx.lineTo(ax - 2, ay + 4);
        ctx.lineTo(ax + 7, ay + 6);
        ctx.stroke();
      }
    } else if (school === 'ice' || school === 'water') {
      for (let i = 0; i < count; i++) {
        const cyc = (t * 0.85 + seed * 0.29 + i * (1 / count)) % 1;
        const px = x + Math.cos(t * 2.6 + i * 2.2 + seed) * (half * 0.62);
        const py = y - half * 0.55 + cyc * (half * 1.05);
        const r = 2.3 * (1 - Math.abs(cyc - 0.5));
        ctx.fillStyle = 'rgba(186, 244, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1, r), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (school === 'psychic' || school === 'poison') {
      for (let i = 0; i < count; i++) {
        const ang = t * 2.3 + seed + i * (Math.PI * 2 / count);
        const px = x + Math.cos(ang) * (half * 0.64);
        const py = y - half * 0.12 + Math.sin(ang) * (half * 0.36);
        ctx.fillStyle = school === 'poison' ? 'rgba(192, 132, 252, 0.8)' : 'rgba(232, 121, 249, 0.85)';
        ctx.beginPath();
        ctx.arc(px, py, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (school === 'grass') {
      for (let i = 0; i < count; i++) {
        const cyc = (t * 0.9 + seed * 0.41 + i * (1 / count)) % 1;
        const px = x + Math.sin(t * 3.1 + i * 2.1 + seed) * (half * 0.58);
        const py = y + half * 0.22 - cyc * (half * 1.1);
        ctx.fillStyle = 'rgba(110, 231, 183, 0.85)';
        ctx.beginPath();
        ctx.ellipse(px, py, 3.2, 1.5, t * 4 + i, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawMonsterSprite(ctx, u, side, isSelected, isDragging, canEvolve = false, canMega = false) {
    const def = UNITS[u.typeId];
    if (!def) return;
    const spKey = getSpriteKeyForUnit(def);
    const img = assets.getSprite(spKey);
    const atkEl = ELEMENTS[def.atk] || ELEMENTS.normal;
    const animStyle = def.animStyle || 'quadruped';
    const isFrozen = (u.freezeTimer || 0) > 0;

    // Authentic game-scale sizing: Lv1 ~48px, Evolved Lv35-100 ~64-82px, Mythics ~86px, MEGA ~98-112px!
    const lvlScale = 0.82
      + Math.min(0.48, Math.log10(Math.max(1, def.lvl)) * 0.24)
      + (def.legendary ? 0.2 : 0)
      + (def.isMega ? 0.24 : 0);
    const baseSize = side === 'wild' ? 54 : 60;
    const size = Math.round(baseSize * lvlScale);
    const half = size * 0.5;

    // Expressive kinetic physics: hover altitude, bounding gallop, tap/idle hops, evolve celebration, attack swing!
    const lungeX = u.lungeX || 0;
    const lungeY = u.lungeY || 0;
    const knockX = u.knockX || 0;
    const knockY = u.knockY || 0;
    const isFloating = animStyle === 'winged' || animStyle === 'flame_float' || animStyle === 'mech_float';
    const hoverY = isFrozen
      ? 0
      : (animStyle === 'winged'
        ? -10 + Math.sin(this.time * 6.0 + u.animSeed) * 6.0
        : (animStyle === 'flame_float' || animStyle === 'mech_float')
          ? -8 + Math.sin(this.time * 3.8 + u.animSeed) * 5.5
          : 0);
    const hoverDriftX = (!isFrozen && (animStyle === 'flame_float' || animStyle === 'winged'))
      ? Math.cos(this.time * 1.9 + u.animSeed) * 3.0
      : 0;

    const walkHop = (!isFrozen && u.isMoving && !isFloating)
      ? Math.abs(Math.sin(u.walkPhase || 0)) * (animStyle === 'heavy' ? -5.5 : -9.5)
      : 0;
    const walkTilt = (!isFrozen && u.isMoving)
      ? Math.sin(u.walkPhase || 0) * (animStyle === 'quadruped' ? 0.14 : 0.10)
      : 0;
    const tapLift = (u.tapBounce || 0) > 0 ? Math.sin((u.tapBounce / 0.36) * Math.PI) * -14 : 0;
    const idleHop = (u.hopBurst || 0) > 0 ? Math.sin((u.hopBurst / 0.38) * Math.PI) * -9.5 : 0;
    const evoBounce = (u.justEvolvedTimer || 0) > 0 ? Math.abs(Math.sin(u.justEvolvedTimer * 15)) * -12 : 0;
    const swingWave = Math.sin((u.attackSwing || 0) * Math.PI);
    const totalLift = hoverY + walkHop + tapLift + idleHop + evoBounce + (isDragging ? -12 : 0);

    const x = u.x + lungeX + knockX + hoverDriftX;
    const y = u.y + lungeY + knockY;
    const castStretch = (u.castAnim || 0) > 0 ? 1.13 : (1 + swingWave * 0.10);
    const breath = isFrozen ? 1.0 : (1 + Math.sin(this.time * 4.5 + u.animSeed) * 0.032) * castStretch;

    ctx.save();

    // 1. MEGA Evolution Rotating Prismatic Halo OR Awakened Passive Elemental Aura underfoot!
    if (def.isMega) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(x, y + half * 0.38);
      ctx.scale(1, 0.52);
      ctx.rotate(this.time * 1.8 + u.animSeed);
      const mr = half * 0.96;
      const mg = ctx.createRadialGradient(0, 0, mr * 0.2, 0, 0, mr);
      mg.addColorStop(0, 'rgba(255, 224, 102, 0.34)');
      mg.addColorStop(0.55, 'rgba(232, 121, 249, 0.32)');
      mg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(0, 0, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, mr * 0.85, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (side !== 'wild' && (def.passiveTier >= 1 || def.traits.includes('aura_atk') || def.traits.includes('aura_def'))) {
      const pulse = 1 + Math.sin(this.time * 5 + u.animSeed) * 0.07 + (u.passiveFlash || 0) * 0.28;
      ctx.save();
      ctx.strokeStyle = atkEl.color;
      ctx.globalAlpha = 0.28 + (def.passiveTier >= 2 ? 0.16 : 0) + (u.passiveFlash || 0) * 0.45;
      ctx.lineWidth = def.passiveTier >= 2 ? 2.2 : 1.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(x, y + half * 0.40, half * 0.76 * pulse, half * 0.36 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. Dynamic Ground Shadow (shrinks organically as creature flies/hops higher!)
    const shadowScale = Math.max(0.52, 1 + totalLift * 0.016);
    const shGrad = ctx.createRadialGradient(x, y + half * 0.42, 2, x, y + half * 0.42, half * 0.72 * shadowScale);
    shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(x, y + half * 0.42, half * 0.72 * shadowScale, half * 0.34 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Classic Warcraft III Selection / Team Ring underfoot
    let ringColor = 'rgba(72, 202, 228, 0.78)';
    if (side === 'ally') ringColor = def.isMega ? '#ffe066' : 'rgba(66, 165, 255, 0.85)';
    if (side === 'enemy') ringColor = 'rgba(242, 68, 68, 0.88)';
    if (def.legendary && side === 'wild') ringColor = 'rgba(216, 148, 255, 0.95)';

    ctx.strokeStyle = isSelected ? '#ffe082' : ringColor;
    ctx.lineWidth = isSelected ? 2.6 : (def.isMega ? 2.8 : (def.legendary ? 2.2 : 1.6));
    if (isSelected || def.legendary || def.isMega) {
      ctx.shadowColor = isSelected ? '#ffd98a' : ringColor;
      ctx.shadowBlur = def.isMega ? 16 : 12;
    }
    ctx.beginPath();
    ctx.ellipse(x, y + half * 0.38, half * 0.58, half * 0.27, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 3b. Back-layer orbiting MEGA crystals (passes BEHIND the creature!)
    this._drawAmbientLifeParticles(ctx, x, y + totalLift, half, def, u, true);

    // 4. PROCEDURAL ANIMATED CREATURE MESH RIG (Wings flap, Flames writhe, Serpents slither, Beasts breathe & gallop!)
    const aspectFixY = this.scaleX / Math.max(0.01, this.scaleY);
    ctx.save();
    ctx.translate(x, y - half * 0.08 + totalLift);
    const facing = u.facing ?? (side === 'enemy' ? 1 : -1);
    const flipX = facing > 0 ? -1 : 1;
    const attackTilt = isFrozen ? 0 : (swingWave * 0.24 * (facing > 0 ? 1 : -1));
    ctx.rotate(walkTilt + attackTilt);
    ctx.scale(flipX * (2 - breath), breath * aspectFixY);

    // Subtle radiant back-glow for MEGA & Frenzy units
    if (def.isMega || (u.frenzyTimer || 0) > 0) {
      ctx.shadowColor = def.isMega ? '#f0abfc' : '#fb7185';
      ctx.shadowBlur = def.isMega ? 18 : 12;
    }

    if (img) {
      this._drawAnimatedCreatureMesh(ctx, img, size, animStyle, this.time, u.animSeed || 0, Boolean(u.isMoving), u.walkPhase || 0, isFrozen, u.attackSwing || 0);
    } else {
      ctx.fillStyle = atkEl.color;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.restore();

    // 4b. Front-layer ambient elemental motes & front MEGA crystals!
    this._drawAmbientLifeParticles(ctx, x, y + totalLift, half, def, u, false);

    // Pulsing Prismatic "🌟MEGA" Beacon (when MAXED & affordable!) OR Golden "Evolvable ▲" Chevron during Prep!
    if (side === 'ally' && canMega) {
      const cy = y - half * 0.96 - 16 + totalLift + Math.sin(this.time * 6 + u.animSeed) * 3;
      ctx.save();
      ctx.fillStyle = 'rgba(42, 14, 62, 0.94)';
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 1.6;
      ctx.shadowColor = '#e879f9';
      ctx.shadowBlur = 12;
      ctx.fillRect(x - 28, cy - 9, 56, 16);
      ctx.strokeRect(x - 28, cy - 9, 56, 16);
      ctx.fillStyle = '#ffe066';
      ctx.font = '900 10px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🌟可超进', x, cy + 3);
      ctx.restore();
    } else if (canEvolve && side === 'ally') {
      const cy = y - half * 0.95 - 12 + totalLift + Math.sin(this.time * 7 + u.animSeed) * 2.5;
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

    // Elemental Status Overlays (Ice Crystal encasement, Burning fire tongues, Shocked static!)
    if (side !== 'wild') {
      drawUnitStatusOverlays(ctx, u, x, y + totalLift, half, this.time);
    }

    // Stun halo
    if (u.stunTimer > 0) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y - half * 0.88 + totalLift, 12, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. Crisp Warcraft III HP Bar + Ultimate Energy Charge Bar!
    if (side !== 'wild' || isSelected || def.legendary) {
      const bw = Math.max(34, Math.min(68, size * 0.72));
      const bh = 4.5;
      const bx = x - bw * 0.5;
      const by = y - half * 0.92 - 8 + totalLift;
      const pct = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
      ctx.fillStyle = 'rgba(5, 8, 12, 0.9)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, side !== 'wild' && u.maxEnergy ? bh + 5 : bh + 2);
      ctx.fillStyle = side === 'enemy' ? '#e63946' : (side === 'wild' ? '#48cae4' : (def.isMega ? '#f0abfc' : '#44d685'));
      ctx.fillRect(bx, by, bw * pct, bh);
      if ((u.shieldHp || 0) > 0) {
        const spct = Math.min(1, u.shieldHp / Math.max(1, u.maxHp));
        ctx.fillStyle = '#fde047';
        ctx.fillRect(bx, by, bw * spct, 2.2);
      }
      if (side !== 'wild' && u.maxEnergy) {
        const epct = Math.max(0, Math.min(1, (u.energy || 0) / u.maxEnergy));
        ctx.fillStyle = epct > 0.82 ? '#ffe066' : '#38bdf8';
        ctx.fillRect(bx, by + bh + 1, bw * epct, 2.2);
      }
    }

    // 6. Clean Compact Name + Price/Level/Passive/MEGA Badge!
    const showName = side === 'wild' || isSelected || def.legendary || def.isMega || side === 'ally';
    if (showName) {
      const rIcon = (ROW_INFO[def.row]?.icon) || '';
      const pTag = (side !== 'wild' && def.passiveTier >= 1) ? def.passiveIcon : '';
      const label = side === 'wild'
        ? `${def.legendary ? '★' : rIcon}${def.name} ${def.catchCost}G`
        : (def.isMega
          ? `🌟${def.name}`
          : `${pTag || rIcon}${def.name}${def.isMaxNormal ? '·满' : (def.lvl > 1 ? `·${def.lvl}` : '')}`);
      ctx.font = (def.legendary || def.isMega) ? '800 11px "Microsoft YaHei", sans-serif' : '700 10px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(label).width + 8;
      const ly = y + half * 0.56 + 10;
      ctx.fillStyle = def.isMega ? 'rgba(42, 14, 62, 0.88)' : 'rgba(7, 11, 16, 0.78)';
      ctx.fillRect(x - tw * 0.5, ly - 10, tw, 13);
      if (def.isMega) {
        ctx.strokeStyle = 'rgba(255, 224, 102, 0.8)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x - tw * 0.5, ly - 10, tw, 13);
      }
      ctx.fillStyle = def.isMega ? '#ffe066' : (def.legendary ? '#ffd98a' : (side === 'enemy' ? '#ffb3b3' : (def.isMaxNormal ? '#fde68a' : '#e6eef8')));
      ctx.textAlign = 'center';
      ctx.fillText(label, x, ly);
    }

    ctx.restore();
  }

  _drawVfx(ctx, player) {
    // 9-School Elemental Projectiles & Foreground Spell Spectacles
    drawProjectiles(ctx, player.projectiles, this.time);
    drawForegroundVfx(ctx, player.vfx);

    // Floating Damage, Ultimate Shouts & Event Callouts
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

  _drawHiddenRelicOrb(ctx, x, y, revealed) {
    const pulse = 1 + Math.sin(this.time * 6) * 0.14;
    const orbImg = assets.getSprite('soul_orb');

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
    ctx.fillText('发现秘境魂匣 · 点击夺取', x, y - 34);
    ctx.restore();
  }

  _renderPlaza(ctx, sim) {
    // REAL PAINTED 3D CENTRAL RELIC PLAZA WITH 7-PEDESTAL FUSION PAVILION!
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

    // Draw hidden Relic Soul Orb if hiding in Plaza!
    if (sim.relicOrb && sim.relicOrb.active && sim.relicOrb.zone === 'plaza') {
      this._drawHiddenRelicOrb(ctx, sim.relicOrb.x, sim.relicOrb.y, sim.relicOrb.revealed);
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
    ctx.fillText('RELIC PLAZA', W * 0.45, H * 0.5 + 3);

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

    if (sim.relicOrb && sim.relicOrb.active) {
      const pt = this.getRelicMinimapPos(sim.relicOrb);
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

  getRelicMinimapPos(pb) {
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
