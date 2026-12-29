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
  wallLeft: 345,
  wallRight: 935,
  battleLeft: 300,
  battleRight: 980,
  wildTop: 112,
  wildBottom: 326,
  fenceY: 364,
  battleTop: 398,
  battleBottom: 642,
  enemySpawnTop: 586,
  enemySpawnBottom: 644,
  forestLeft: 1025,
  forestRight: 1215,
  totems: [
    { x: 496, y: 248 },
    { x: 782, y: 248 },
  ],
  torches: [
    { x: 378, y: 124 }, { x: 902, y: 124 },
    { x: 344, y: 256 }, { x: 936, y: 256 },
    { x: 286, y: 492 }, { x: 992, y: 492 },
  ],
};

// Exact measured center of the glowing hexagram circle in assets/bg/bg_plaza.jpg!
export const PLAZA_HEX_CENTER = { x: 433, y: 362 };

// Exact positions of the 7 carved stone pedestals in assets/bg/bg_plaza.jpg (7-Slot Rotating MEGA Altar!)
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

    // Base fit transform (computed on resize/camera mode switch)
    this.baseScaleX = 1;
    this.baseScaleY = 1;
    this.baseOffsetX = 0;
    this.baseOffsetY = 0;

    // Interactive user zoom & pan ("拉大看" — pinch-to-zoom, mouse wheel, +/- buttons, drag pan!)
    this.camZoom = 1.0;
    this.camPanX = 0;
    this.camPanY = 0;
    this.minZoom = 1.0;
    this.maxZoom = 2.6;

    // Effective transform (base * zoom + pan)
    this.scaleX = 1;
    this.scaleY = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.viewW = 1;
    this.viewH = 1;

    this.isPortrait = false;
    this.time = 0;
    this.shake = 0;

    this.embers = Array.from({ length: 18 }, () => ({
      x: Math.random() * LANE_W,
      y: Math.random() * LANE_H,
      vx: (Math.random() - 0.5) * 14,
      vy: -10 - Math.random() * 16,
      r: 1.2 + Math.random() * 1.8,
      a: 0.22 + Math.random() * 0.4,
    }));

    this.resize();
  }

  triggerShake(amount = 6) {
    this.shake = Math.max(this.shake, amount);
  }

  resetCameraView() {
    this.camZoom = 1.0;
    this.camPanX = 0;
    this.camPanY = 0;
    this._syncEffectiveTransform();
  }

  setZoom(nextZoom, pivotClientX = null, pivotClientY = null) {
    const clamped = Math.max(this.minZoom, Math.min(this.maxZoom, nextZoom));
    if (Math.abs(clamped - this.camZoom) < 0.001) return this.camZoom;

    const rect = this.canvas.getBoundingClientRect();
    const px = pivotClientX !== null ? (pivotClientX - rect.left) : (this.viewW * 0.5);
    const py = pivotClientY !== null ? (pivotClientY - rect.top) : (this.viewH * 0.5);

    // Keep exact world point under cursor/fingers anchored during zoom!
    const worldX = (px - this.offsetX) / Math.max(0.01, this.scaleX);
    const worldY = (py - this.offsetY) / Math.max(0.01, this.scaleY);

    this.camZoom = clamped;
    const newSX = this.baseScaleX * this.camZoom;
    const newSY = this.baseScaleY * this.camZoom;
    const desiredOffX = px - worldX * newSX;
    const desiredOffY = py - worldY * newSY;

    // Derive pan offset from base center zoom
    const centerOffX = this.viewW * 0.5 + (this.baseOffsetX - this.viewW * 0.5) * this.camZoom;
    const centerOffY = this.viewH * 0.5 + (this.baseOffsetY - this.viewH * 0.5) * this.camZoom;
    this.camPanX = desiredOffX - centerOffX;
    this.camPanY = desiredOffY - centerOffY;

    this._syncEffectiveTransform();
    return this.camZoom;
  }

  panByScreenDelta(dx, dy) {
    this.camPanX += dx;
    this.camPanY += dy;
    this._syncEffectiveTransform();
  }

  _syncEffectiveTransform() {
    this.scaleX = this.baseScaleX * this.camZoom;
    this.scaleY = this.baseScaleY * this.camZoom;
    const centerOffX = this.viewW * 0.5 + (this.baseOffsetX - this.viewW * 0.5) * this.camZoom;
    const centerOffY = this.viewH * 0.5 + (this.baseOffsetY - this.viewH * 0.5) * this.camZoom;

    let effOffX = centerOffX + this.camPanX;
    let effOffY = centerOffY + this.camPanY;

    // Generous clamping across the full 1280x720 painted scene so you can pan into forests, ruins & pedestals
    // without ever scrolling off into black space!
    const worldW = LANE_W * this.scaleX;
    const worldH = LANE_H * this.scaleY;

    if (worldW <= this.viewW) {
      effOffX = (this.viewW - worldW) * 0.5;
    } else {
      const minX = this.viewW - worldW;
      const maxX = 0;
      effOffX = Math.max(minX, Math.min(maxX, effOffX));
    }

    if (worldH <= this.viewH) {
      effOffY = (this.viewH - worldH) * 0.5;
    } else {
      const minY = this.viewH - worldH;
      const maxY = 0;
      effOffY = Math.max(minY, Math.min(maxY, effOffY));
    }

    this.camPanX = effOffX - centerOffX;
    this.camPanY = effOffY - centerOffY;
    this.offsetX = effOffX;
    this.offsetY = effOffY;
  }

  resize(camMode = 'lane') {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const rw = Math.max(1, rect.width);
    const rh = Math.max(1, rect.height);
    this.viewW = rw;
    this.viewH = rh;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(rw * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(rh * this.dpr));

    const aspect = rw / rh;
    this.isPortrait = aspect < 1.15;

    if (this.isPortrait && camMode === 'lane') {
      this.baseScaleX = rw / 720;
      const targetScaleY = rh / 685;
      this.baseScaleY = Math.max(this.baseScaleX, Math.min(this.baseScaleX * 1.5, targetScaleY));
      this.baseOffsetX = rw * 0.5 - 640 * this.baseScaleX;
      this.baseOffsetY = rh * 0.5 - 368 * this.baseScaleY;
    } else if (this.isPortrait && camMode === 'plaza') {
      // Balanced portrait plaza framing: fits Hexagram Boss (x=292..574) + ALL 7 MEGA Pedestals (x=900..1195) cleanly!
      const s = rw / 985;
      this.baseScaleX = s;
      this.baseScaleY = Math.min(s * 1.24, rh / 640);
      this.baseOffsetX = rw * 0.5 - 742 * this.baseScaleX;
      this.baseOffsetY = rh * 0.5 - 360 * this.baseScaleY;
    } else {
      const sx = rw / LANE_W;
      const sy = rh / LANE_H;
      const s = Math.max(sx, sy) > Math.min(sx, sy) * 1.22 ? Math.min(sx, sy) : Math.max(sx, sy);
      this.baseScaleX = s;
      this.baseScaleY = s;
      this.baseOffsetX = (rw - LANE_W * s) * 0.5;
      this.baseOffsetY = (rh - LANE_H * s) * 0.5;
    }
    this._syncEffectiveTransform();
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
      this.resetCameraView();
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

    const bgImg = assets.getBg('lane');
    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, LANE_W, LANE_H);
    } else {
      ctx.fillStyle = '#142019';
      ctx.fillRect(0, 0, LANE_W, LANE_H);
    }

    // Flickering wall torch pools
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < ZONES.torches.length; i++) {
      const t = ZONES.torches[i];
      const flick = 0.88 + Math.sin(this.time * 10 + i * 2.3) * 0.12;
      ctx.fillStyle = 'rgba(255, 150, 45, 0.14)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 44 * flick, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (sim.phase === 'prep' && laneIdx === 0 && (viewState.draggingUid || viewState.selectedOwnedId)) {
      const activeUid = viewState.draggingUid || viewState.selectedOwnedId;
      const activeUnit = player.owned.find(o => o.uid === activeUid);
      const activeDef = activeUnit ? UNITS[activeUnit.typeId] : null;
      if (activeUnit && activeDef) {
        this._drawFormationGuidance(ctx, activeUnit, activeDef, Boolean(viewState.draggingUid));
      }
    }

    this._drawDefenseWarningLine(ctx, sim.phase === 'battle');

    for (let i = 0; i < 2; i++) {
      this._drawFinderRuneOverlay(ctx, ZONES.totems[i].x, ZONES.totems[i].y, player.finders[i], i + 1);
    }

    this._drawHarvesters(ctx, player);
    drawGroundDecals(ctx, player.vfx, this.time);

    // Depth-sorted Stationary Animated Wild Creatures in Upper Wild Pen
    const sortedWilds = [...player.wilds].sort((a, b) => a.y - b.y);
    for (const w of sortedWilds) {
      const isSelected = viewState.selectedWildId === w.uid;
      this._drawMonsterSprite(ctx, w, 'wild', isSelected, false);
    }

    // Depth-sorted Battle Area Armies
    if (sim.phase === 'prep') {
      const sortedOwned = [...player.owned].sort((a, b) => a.y - b.y);
      for (const u of sortedOwned) {
        const isSel = viewState.selectedOwnedId === u.uid;
        const isDrag = viewState.draggingUid === u.uid;
        const uDef = UNITS[u.typeId];
        const nextId = uDef?.next?.[0];
        const canEvolve = Boolean(laneIdx === 0 && nextId && UNITS[nextId] && player.gold >= UNITS[nextId].cost);
        // STRICT PC RULE: canMega beacon ONLY shows when Lv.100 MAX AND matched on THIS WAVE's 7 MEGA Pedestals!
        const canMega = Boolean(laneIdx === 0 && uDef?.isMaxNormal && sim.getMegaOfferForUnit(u.typeId));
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

    this._drawVfx(ctx, player);

    // Hidden Mystic Egg (if secretly tucked in this lane — NO huge flashing spoiler banner!)
    if (sim.mysticEgg && sim.mysticEgg.active && sim.mysticEgg.zone === `lane_${laneIdx}`) {
      this._drawHiddenMysticEgg(ctx, sim.mysticEgg.x, sim.mysticEgg.y);
    }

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

    const atkR = Math.max(34, Math.min(208, def.range * 0.34));
    ctx.strokeStyle = 'rgba(114, 239, 221, 0.52)';
    ctx.fillStyle = 'rgba(114, 239, 221, 0.05)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(unit.x, unit.y, atkR, atkR * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const specialR = def.skillId === 'tesla_spray' ? 152
      : (def.traits.includes('aura_atk') || def.traits.includes('aura_def')) ? 135
      : def.traits.includes('explode') ? 120
      : (def.skillId === 'phoenix_freeze' || def.skillId === 'counter_freeze') ? 110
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
    const alpha = inBattle ? 0.68 + Math.sin(this.time * 7) * 0.24 : 0.32;
    ctx.save();
    if (inBattle) {
      ctx.strokeStyle = `rgba(255, 56, 56, ${alpha * 0.32})`;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(ZONES.wallLeft, y);
      ctx.lineTo(ZONES.wallRight, y);
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(255, 78, 78, ${alpha})`;
    ctx.lineWidth = inBattle ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(ZONES.wallLeft, y);
    ctx.lineTo(ZONES.wallRight, y);
    ctx.stroke();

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
    const pulse = 0.65 + Math.sin(this.time * 3.5 + idx) * 0.25;
    ctx.globalAlpha = 0.32 * pulse;
    ctx.fillStyle = el.color;
    ctx.beginPath();
    ctx.arc(x, y - 14, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = el.color;
    ctx.beginPath();
    ctx.arc(x, y - 14, 5.5, 0, Math.PI * 2);
    ctx.fill();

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
    const aspectFixY = this.scaleX / Math.max(0.01, this.scaleY);
    for (let i = 0; i < player.harvesters; i++) {
      const hx = 1065 + (i % 2) * 58 + Math.sin(this.time * 2.5 + i) * 5;
      const hy = 270 + Math.floor(i / 2) * 105;
      const chop = Math.sin(this.time * 6.5 + i * 1.5) * 0.14;

      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(hx, hy + 20, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(hx, hy);
      ctx.scale(1, aspectFixY);
      ctx.rotate(chop);
      if (img) ctx.drawImage(img, -28, -32, 56, 56);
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

  // Ultra-smooth 60 FPS Mobile-Optimized Procedural 2D Skeletal/Mesh Deformation Engine!
  _drawAnimatedCreatureMesh(ctx, img, size, animStyle, t, seed, isMoving, walkPhase, isFrozen, attackSwing) {
    const half = size * 0.5;
    const iw = img.naturalWidth || 220;
    const ih = img.naturalHeight || 220;

    if (isFrozen) {
      ctx.drawImage(img, -half, -half, size, size);
      return;
    }

    // 1. WINGED: Real 3-piece articulated wing-flapping rig!
    if (animStyle === 'winged') {
      const flapSpeed = isMoving ? 10.5 : (attackSwing > 0 ? 13.5 : 5.8);
      const flapAmp = isMoving ? 0.34 : (attackSwing > 0 ? 0.40 : 0.25);
      const flapPhase = t * flapSpeed + seed;
      const flapAng = Math.sin(flapPhase) * flapAmp;
      const wingScaleY = 1 - Math.abs(flapAng) * 0.24;
      const bodyLift = Math.sin(flapPhase - 0.65) * (size * 0.04);

      ctx.save();
      ctx.translate(-size * 0.14, -size * 0.02 + bodyLift * 0.4);
      ctx.rotate(flapAng);
      ctx.scale(1, wingScaleY);
      ctx.drawImage(img, 0, 0, iw * 0.375, ih, -size * 0.36, -size * 0.48, size * 0.375, size);
      ctx.restore();

      ctx.save();
      ctx.translate(size * 0.14, -size * 0.02 + bodyLift * 0.4);
      ctx.rotate(-flapAng);
      ctx.scale(1, wingScaleY);
      ctx.drawImage(img, iw * 0.625, 0, iw * 0.375, ih, -size * 0.015, -size * 0.48, size * 0.375, size);
      ctx.restore();

      ctx.drawImage(img, iw * 0.34, 0, iw * 0.32, ih, -size * 0.16, -half + bodyLift, size * 0.32, size);
      return;
    }

    // 2. FLAME_FLOAT: Smooth 4-slice living flame/spirit ribbon wave!
    if (animStyle === 'flame_float') {
      const strips = 4;
      const sh = ih / strips;
      const dh = size / strips;
      const speed = isMoving ? 9.2 : 6.8;
      for (let i = 0; i < strips; i++) {
        const uFrac = i / (strips - 1);
        const edgeWeight = 0.48 + Math.abs(uFrac - 0.42) * 1.4;
        const waveX = Math.sin(t * speed + seed - uFrac * 2.9) * (size * 0.056) * edgeWeight;
        const wScale = 1 + Math.sin(t * (speed + 1.2) + seed + i * 0.9) * 0.05;
        const dw = size * wScale;
        ctx.drawImage(img, 0, i * sh, iw, sh + 0.6, -dw * 0.5 + waveX, -half + i * dh, dw, dh + 1.2);
      }
      return;
    }

    // 3. SERPENT: Smooth 4-slice traveling S-curve spine slither!
    if (animStyle === 'serpent') {
      const strips = 4;
      const sh = ih / strips;
      const dh = size / strips;
      const speed = isMoving ? 9.0 : 5.4;
      const amp = (isMoving ? 0.084 : 0.054) * size;
      for (let i = 0; i < strips; i++) {
        const waveX = Math.sin(t * speed + seed + i * 0.95) * amp;
        ctx.drawImage(img, 0, i * sh, iw, sh + 0.6, -half + waveX, -half + i * dh, size, dh + 1.2);
      }
      return;
    }

    // 4. MECH_FLOAT: Levitating magnetic/arcane gyration + pulse!
    if (animStyle === 'mech_float') {
      const gyrate = Math.sin(t * 3.2 + seed) * 0.14;
      const pulse = 1 + Math.sin(t * 7.2 + seed) * 0.048;
      ctx.save();
      ctx.rotate(gyrate);
      ctx.scale(pulse, 2 - pulse);
      ctx.drawImage(img, -half, -half, size, size);
      ctx.restore();
      return;
    }

    // 5. HEAVY: Rooted legs + heavy breathing upper torso & shoulder sway!
    if (animStyle === 'heavy') {
      const breath = Math.sin(t * 3.4 + seed);
      const sway = Math.sin(t * 2.1 + seed) * 0.065;
      ctx.drawImage(img, 0, ih * 0.65, iw, ih * 0.35, -half, -half + size * 0.65, size, size * 0.35);
      ctx.save();
      ctx.translate(0, size * 0.17 + breath * size * 0.024);
      ctx.rotate(sway);
      ctx.scale(1 - breath * 0.028, 1 + breath * 0.052);
      ctx.drawImage(img, 0, 0, iw, ih * 0.70, -half, -size * 0.67, size, size * 0.70);
      ctx.restore();
      return;
    }

    // 6. AGILE: Crisp fighting stance bobbing + torso lean!
    if (animStyle === 'agile') {
      const stance = Math.sin(t * 6.2 + seed);
      const lean = Math.sin(t * 3.1 + seed) * 0.095;
      ctx.drawImage(img, 0, ih * 0.64, iw, ih * 0.36, -half, -half + size * 0.64, size, size * 0.36);
      ctx.save();
      ctx.translate(0, size * 0.16 + Math.abs(stance) * -size * 0.04);
      ctx.rotate(lean);
      ctx.drawImage(img, 0, 0, iw, ih * 0.69, -half, -size * 0.66, size, size * 0.69);
      ctx.restore();
      return;
    }

    // 7. QUADRUPED: Grounded paws + breathing chest + swaying head/tail (or gallop bounce in battle!)
    if (isMoving) {
      const gallop = Math.sin(walkPhase);
      ctx.save();
      ctx.scale(1 + gallop * 0.08, 1 - gallop * 0.07);
      ctx.drawImage(img, -half, -half, size, size);
      ctx.restore();
      return;
    }
    const breath = Math.sin(t * 4.2 + seed);
    const sway = Math.sin(t * 2.4 + seed) * (size * 0.03);
    ctx.drawImage(img, 0, ih * 0.72, iw, ih * 0.28, -half, -half + size * 0.72, size, size * 0.28);
    ctx.drawImage(
      img,
      0, ih * 0.35, iw, ih * 0.41,
      -half + sway * 0.5, -half + size * 0.35 + breath * size * 0.022,
      size * (1 + breath * 0.032), size * 0.41
    );
    const headBob = Math.sin(t * 4.2 + seed - 0.55) * (size * 0.028);
    ctx.drawImage(img, 0, 0, iw, ih * 0.39, -half + sway, -half + headBob, size, size * 0.39);
  }

  _drawAmbientLifeParticles(ctx, x, y, half, def, u, isBehind, isWild) {
    const t = this.time;
    const seed = u.animSeed || 0;

    if (def.isMega || u.isPlazaBoss) {
      const palette = u.isPlazaBoss ? ['#ff4d6d', '#ffe066', '#c084fc'] : ['#ffe066', '#e879f9', '#38bdf8'];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const ang = t * 2.8 + seed + (i * Math.PI * 2) / 3;
        const depth = Math.sin(ang);
        if ((isBehind && depth >= 0) || (!isBehind && depth < 0)) continue;
        const ox = x + Math.cos(ang) * (half * 0.92);
        const oy = y - half * 0.08 + depth * (half * 0.34) + Math.sin(t * 5 + i) * 3;
        const r = 4.0 + (depth + 1) * 1.2;
        ctx.fillStyle = palette[i];
        ctx.beginPath();
        ctx.moveTo(ox, oy - r * 1.4);
        ctx.lineTo(ox + r, oy);
        ctx.lineTo(ox, oy + r * 1.4);
        ctx.lineTo(ox - r, oy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    if (isBehind) return;

    // Keep wilds super clean & silky fast on mobile: 1 subtle mote for wilds, 2-3 for evolved/MEGA!
    const school = def.school || def.atk || 'normal';
    const count = isWild ? 1 : (def.isMega ? 3 : (def.passiveTier >= 1 ? 2 : 1));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (school === 'fire' || school === 'dragon') {
      for (let i = 0; i < count; i++) {
        const cyc = (t * 1.2 + seed * 0.37 + i * (1 / count)) % 1;
        const px = x + Math.sin(t * 5.0 + i * 2.4 + seed) * (half * 0.45);
        const py = y + half * 0.25 - cyc * (half * 1.2);
        const r = (2.2 + (def.passiveTier || 0) * 0.55) * (1 - cyc * 0.55);
        ctx.fillStyle = cyc < 0.45 ? 'rgba(255, 232, 130, 0.88)' : 'rgba(255, 95, 30, 0.74)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (school === 'lightning') {
      if (Math.sin(t * 10 + seed) > 0.05) {
        const ang = (t * 3.5 + seed) % (Math.PI * 2);
        const ax = x + Math.cos(ang) * half * 0.6;
        const ay = y - half * 0.1 + Math.sin(ang) * half * 0.42;
        ctx.strokeStyle = def.isMega ? '#7dd3fc' : '#ffe14d';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ax - 6, ay - 4);
        ctx.lineTo(ax + 1, ay - 1);
        ctx.lineTo(ax - 2, ay + 4);
        ctx.lineTo(ax + 6, ay + 5);
        ctx.stroke();
      }
    } else if (school === 'ice' || school === 'water') {
      for (let i = 0; i < count; i++) {
        const cyc = (t * 0.8 + seed * 0.29 + i * (1 / count)) % 1;
        const px = x + Math.cos(t * 2.5 + i * 2.2 + seed) * (half * 0.58);
        const py = y - half * 0.5 + cyc * (half * 1.0);
        ctx.fillStyle = 'rgba(186, 244, 255, 0.8)';
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (school === 'psychic' || school === 'poison') {
      for (let i = 0; i < count; i++) {
        const ang = t * 2.2 + seed + i * (Math.PI * 2 / count);
        const px = x + Math.cos(ang) * (half * 0.6);
        const py = y - half * 0.12 + Math.sin(ang) * (half * 0.34);
        ctx.fillStyle = school === 'poison' ? 'rgba(192, 132, 252, 0.78)' : 'rgba(232, 121, 249, 0.82)';
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (school === 'grass') {
      for (let i = 0; i < count; i++) {
        const cyc = (t * 0.85 + seed * 0.41 + i * (1 / count)) % 1;
        const px = x + Math.sin(t * 3.0 + i * 2.1 + seed) * (half * 0.55);
        const py = y + half * 0.2 - cyc * (half * 1.05);
        ctx.fillStyle = 'rgba(110, 231, 183, 0.82)';
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawMonsterSprite(ctx, u, side, isSelected, isDragging, canEvolve = false, canMega = false, scaleOverride = 1.0) {
    const def = UNITS[u.typeId];
    if (!def) return;
    const spKey = getSpriteKeyForUnit(def);
    const img = assets.getSprite(spKey);
    const atkEl = ELEMENTS[def.atk] || ELEMENTS.normal;
    const animStyle = def.animStyle || 'quadruped';
    const isFrozen = (u.freezeTimer || 0) > 0;
    const isWild = side === 'wild';

    const lvlScale = (0.82
      + Math.min(0.48, Math.log10(Math.max(1, def.lvl)) * 0.24)
      + (def.legendary ? 0.18 : 0)
      + (def.isMega ? 0.22 : 0)) * scaleOverride;
    const baseSize = isWild ? 52 : 60;
    const size = Math.round(baseSize * lvlScale);
    const half = size * 0.5;

    const lungeX = u.lungeX || 0;
    const lungeY = u.lungeY || 0;
    const knockX = u.knockX || 0;
    const knockY = u.knockY || 0;
    const isFloating = animStyle === 'winged' || animStyle === 'flame_float' || animStyle === 'mech_float';
    const hoverY = isFrozen
      ? 0
      : (animStyle === 'winged'
        ? -9 + Math.sin(this.time * 5.8 + u.animSeed) * 5.5
        : (animStyle === 'flame_float' || animStyle === 'mech_float')
          ? -7 + Math.sin(this.time * 3.6 + u.animSeed) * 5.0
          : 0);
    const hoverDriftX = (!isFrozen && !isWild && (animStyle === 'flame_float' || animStyle === 'winged'))
      ? Math.cos(this.time * 1.9 + u.animSeed) * 2.5
      : 0;

    const walkHop = (!isFrozen && u.isMoving && !isFloating)
      ? Math.abs(Math.sin(u.walkPhase || 0)) * (animStyle === 'heavy' ? -5.5 : -9.0)
      : 0;
    const walkTilt = (!isFrozen && u.isMoving)
      ? Math.sin(u.walkPhase || 0) * (animStyle === 'quadruped' ? 0.13 : 0.09)
      : 0;
    const tapLift = (u.tapBounce || 0) > 0 ? Math.sin((u.tapBounce / 0.36) * Math.PI) * -14 : 0;
    const evoBounce = (u.justEvolvedTimer || 0) > 0 ? Math.abs(Math.sin(u.justEvolvedTimer * 15)) * -12 : 0;
    const swingWave = Math.sin((u.attackSwing || 0) * Math.PI);
    const totalLift = hoverY + walkHop + tapLift + evoBounce + (isDragging ? -12 : 0);

    const x = u.x + lungeX + knockX + hoverDriftX;
    const y = u.y + lungeY + knockY;
    const castStretch = (u.castAnim || 0) > 0 ? 1.12 : (1 + swingWave * 0.10);
    const breath = isFrozen ? 1.0 : (1 + Math.sin(this.time * 4.2 + u.animSeed) * 0.028) * castStretch;

    ctx.save();

    // 1. MEGA / Boss Rotating Halo OR Awakened Passive Aura underfoot (ZERO shadowBlur for 60 FPS!)
    if (def.isMega || u.isPlazaBoss) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(x, y + half * 0.38);
      ctx.scale(1, 0.52);
      ctx.rotate(this.time * 1.8 + (u.animSeed || 0));
      const mr = half * 0.94;
      ctx.fillStyle = u.isPlazaBoss ? 'rgba(255, 65, 95, 0.22)' : 'rgba(232, 121, 249, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = u.isPlazaBoss ? '#ff6b81' : '#ffe066';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, mr * 0.85, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (!isWild && (def.passiveTier >= 1 || def.traits.includes('aura_atk') || def.traits.includes('aura_def'))) {
      const pulse = 1 + Math.sin(this.time * 4.8 + u.animSeed) * 0.06 + (u.passiveFlash || 0) * 0.26;
      ctx.strokeStyle = atkEl.color;
      ctx.globalAlpha = 0.28 + (def.passiveTier >= 2 ? 0.16 : 0) + (u.passiveFlash || 0) * 0.42;
      ctx.lineWidth = def.passiveTier >= 2 ? 2.2 : 1.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(x, y + half * 0.40, half * 0.75 * pulse, half * 0.35 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // 2. Fast Ground Shadow (solid alpha ellipse — zero per-frame gradient allocation!)
    const shadowScale = Math.max(0.54, 1 + totalLift * 0.015);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(x, y + half * 0.41, half * 0.64 * shadowScale, half * 0.29 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Selection / Team Ring underfoot (fast double-ring glow instead of slow shadowBlur!)
    let ringColor = 'rgba(72, 202, 228, 0.75)';
    if (side === 'ally') ringColor = def.isMega ? '#ffe066' : 'rgba(66, 165, 255, 0.85)';
    if (side === 'enemy') ringColor = u.isPlazaBoss ? '#ff3b5c' : 'rgba(242, 68, 68, 0.88)';
    if (def.legendary && isWild) ringColor = 'rgba(216, 148, 255, 0.95)';

    if (isSelected || def.isMega || u.isPlazaBoss) {
      ctx.strokeStyle = isSelected ? 'rgba(255, 224, 130, 0.35)' : (u.isPlazaBoss ? 'rgba(255, 60, 95, 0.35)' : 'rgba(240, 171, 252, 0.35)');
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(x, y + half * 0.38, half * 0.6, half * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = isSelected ? '#ffe082' : ringColor;
    ctx.lineWidth = isSelected ? 2.4 : (def.isMega || u.isPlazaBoss ? 2.6 : (def.legendary ? 2.1 : 1.5));
    ctx.beginPath();
    ctx.ellipse(x, y + half * 0.38, half * 0.58, half * 0.27, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3b. Back-layer orbiting MEGA/Boss crystals
    this._drawAmbientLifeParticles(ctx, x, y + totalLift, half, def, u, true, isWild);

    // 4. PROCEDURAL ANIMATED CREATURE MESH RIG
    const aspectFixY = this.scaleX / Math.max(0.01, this.scaleY);
    ctx.save();
    ctx.translate(x, y - half * 0.08 + totalLift);
    const facing = u.facing ?? (side === 'enemy' ? 1 : -1);
    const flipX = facing > 0 ? -1 : 1;
    const attackTilt = isFrozen ? 0 : (swingWave * 0.22 * (facing > 0 ? 1 : -1));
    ctx.rotate(walkTilt + attackTilt);
    ctx.scale(flipX * (2 - breath), breath * aspectFixY);

    if (img) {
      this._drawAnimatedCreatureMesh(ctx, img, size, animStyle, this.time, u.animSeed || 0, Boolean(u.isMoving), u.walkPhase || 0, isFrozen, u.attackSwing || 0);
    } else {
      ctx.fillStyle = atkEl.color;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4b. Front-layer ambient life motes & MEGA/Boss crystals
    this._drawAmbientLifeParticles(ctx, x, y + totalLift, half, def, u, false, isWild);

    // Pulsing "🌟本波超进" Beacon (ONLY when Lv.100 MAX + matched on current wave's 7 pedestals!) OR Golden "▲"
    if (side === 'ally' && canMega) {
      const cy = y - half * 0.96 - 16 + totalLift + Math.sin(this.time * 6 + u.animSeed) * 3;
      ctx.fillStyle = 'rgba(42, 14, 62, 0.94)';
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 1.6;
      ctx.fillRect(x - 30, cy - 9, 60, 16);
      ctx.strokeRect(x - 30, cy - 9, 60, 16);
      ctx.fillStyle = '#ffe066';
      ctx.font = '900 10px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🌟可超进', x, cy + 3);
    } else if (canEvolve && side === 'ally') {
      const cy = y - half * 0.95 - 12 + totalLift + Math.sin(this.time * 7 + u.animSeed) * 2.5;
      ctx.fillStyle = '#ffd966';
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
    }

    if (!isWild) {
      drawUnitStatusOverlays(ctx, u, x, y + totalLift, half, this.time);
    }

    if (u.stunTimer > 0) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y - half * 0.88 + totalLift, 12, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. HP Bar + Ultimate Energy Bar
    if (!isWild || isSelected || def.legendary) {
      const bw = u.isPlazaBoss ? 112 : Math.max(34, Math.min(68, size * 0.72));
      const bh = u.isPlazaBoss ? 7 : 4.5;
      const bx = x - bw * 0.5;
      const by = y - half * 0.92 - 9 + totalLift;
      const pct = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
      ctx.fillStyle = 'rgba(5, 8, 12, 0.92)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, !isWild && u.maxEnergy ? bh + 5 : bh + 2);
      ctx.fillStyle = u.isPlazaBoss ? '#ff3b5c' : (side === 'enemy' ? '#e63946' : (isWild ? '#48cae4' : (def.isMega ? '#f0abfc' : '#44d685')));
      ctx.fillRect(bx, by, bw * pct, bh);
      if ((u.shieldHp || 0) > 0) {
        const spct = Math.min(1, u.shieldHp / Math.max(1, u.maxHp));
        ctx.fillStyle = '#fde047';
        ctx.fillRect(bx, by, bw * spct, 2.5);
      }
      if (!isWild && u.maxEnergy) {
        const epct = Math.max(0, Math.min(1, (u.energy || 0) / u.maxEnergy));
        ctx.fillStyle = epct > 0.82 ? '#ffe066' : '#38bdf8';
        ctx.fillRect(bx, by + bh + 1, bw * epct, 2.2);
      }
    }

    // 6. Clean Name / Price / Level / Boss Tag
    const showName = isWild || isSelected || def.legendary || def.isMega || u.isPlazaBoss || side === 'ally';
    if (showName && !u.skipLabel) {
      const rIcon = (ROW_INFO[def.row]?.icon) || '';
      const pTag = (!isWild && def.passiveTier >= 1) ? def.passiveIcon : '';
      const label = u.isPlazaBoss
        ? `☠ ${u.title || def.name}`
        : isWild
          ? (isSelected || def.legendary
            ? `${def.legendary ? '★' : rIcon}${def.name} ${def.catchCost}G`
            : `${def.name}${def.catchCost}G`)
          : (def.isMega
            ? `🌟${def.name}`
            : `${pTag || rIcon}${def.name}${def.isMaxNormal ? '·满' : (def.lvl > 1 ? `·${def.lvl}` : '')}`);
      const isCompactWild = isWild && !isSelected && !def.legendary;
      ctx.font = (def.legendary || def.isMega || u.isPlazaBoss)
        ? '800 11px "Microsoft YaHei", sans-serif'
        : (isCompactWild ? '700 9px "Microsoft YaHei", sans-serif' : '700 10px "Microsoft YaHei", sans-serif');
      const tw = ctx.measureText(label).width + (isCompactWild ? 5 : 8);
      const pillH = isCompactWild ? 11.5 : 13;
      const ly = y + half * 0.56 + (isCompactWild ? 9 : 10);
      ctx.fillStyle = u.isPlazaBoss ? 'rgba(58, 10, 22, 0.92)' : (def.isMega ? 'rgba(42, 14, 62, 0.88)' : 'rgba(7, 11, 16, 0.78)');
      ctx.fillRect(x - tw * 0.5, ly - pillH + 2.5, tw, pillH);
      if (def.isMega || u.isPlazaBoss) {
        ctx.strokeStyle = u.isPlazaBoss ? '#ff6b81' : 'rgba(255, 224, 102, 0.8)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x - tw * 0.5, ly - pillH + 2.5, tw, pillH);
      }
      ctx.fillStyle = u.isPlazaBoss ? '#ffccd5' : (def.isMega ? '#ffe066' : (def.legendary ? '#ffd98a' : (side === 'enemy' ? '#ffb3b3' : (def.isMaxNormal ? '#fde68a' : '#e6eef8'))));
      ctx.textAlign = 'center';
      ctx.fillText(label, x, ly);
    }

    ctx.restore();
  }

  _drawVfx(ctx, laneOrRaid) {
    drawProjectiles(ctx, laneOrRaid.projectiles, this.time);
    drawForegroundVfx(ctx, laneOrRaid.vfx);

    for (const ft of laneOrRaid.floatTexts) {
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

  // Naturally-blended Hidden Mystic Egg ("抓这个蛋 需要玩家自己寻找" — subtle shimmer, ZERO giant neon billboard!)
  _drawHiddenMysticEgg(ctx, x, y) {
    const aspectFixY = this.scaleX / Math.max(0.01, this.scaleY);
    const wobble = Math.sin(this.time * 4.5) * 0.08;
    const shimmer = 0.22 + Math.sin(this.time * 3.2) * 0.14;

    ctx.save();
    // Subtle soft ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gentle arcane shimmer halo (subtle enough that you genuinely need to scan with your eyes!)
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255, 224, 120, ${shimmer})`;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    // Hand-drawn speckled Mystic Spirit Egg (1:1 aspect-safe on portrait!)
    ctx.translate(x, y);
    ctx.scale(1, aspectFixY);
    ctx.rotate(wobble);

    const g = ctx.createRadialGradient(-4, -5, 2, 0, 0, 15);
    g.addColorStop(0, '#fff7d6');
    g.addColorStop(0.55, '#e8b954');
    g.addColorStop(1, '#7c4a12');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#fff0b3';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Mystic teal-violet rune spots on the eggshell
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(-3.5, -2, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c084fc';
    ctx.beginPath(); ctx.arc(4, 2.5, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath(); ctx.arc(-2, 6, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  _renderPlaza(ctx, sim) {
    const bgImg = assets.getBg('plaza');
    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, LANE_W, LANE_H);
    } else {
      ctx.fillStyle = '#181f28';
      ctx.fillRect(0, 0, LANE_W, LANE_H);
    }

    // 1. CENTRAL HEXAGRAM BOSS ARENA ("后期图片上这个区会刷出怪 一次比一次强"!)
    const hx = PLAZA_HEX_CENTER.x;
    const hy = PLAZA_HEX_CENTER.y;
    drawGroundDecals(ctx, sim.plazaRaid.vfx, this.time);

    if (!sim.plazaBoss) {
      // Countdown inscription before Boss awakens
      ctx.save();
      const pulse = 0.55 + Math.sin(this.time * 3) * 0.2;
      ctx.strokeStyle = `rgba(114, 239, 221, ${pulse * 0.5})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(hx, hy, 122, 82, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const txt = `⚡ 遗迹魔窟 · 第 ${sim.bossUnlockWave} 波将刷出首领（一次比一次强）`;
      ctx.font = '800 12px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(txt).width + 18;
      ctx.fillStyle = 'rgba(10, 16, 26, 0.86)';
      ctx.fillRect(hx - tw * 0.5, hy - 12, tw, 24);
      ctx.strokeStyle = 'rgba(114, 239, 221, 0.65)';
      ctx.strokeRect(hx - tw * 0.5, hy - 12, tw, 24);
      ctx.fillStyle = '#a5f3fc';
      ctx.textAlign = 'center';
      ctx.fillText(txt, hx, hy + 4);
      ctx.restore();
    } else if (sim.plazaBoss.alive) {
      const boss = sim.plazaBoss;
      // Pulsing crimson-violet danger zone around the hexagram circle!
      ctx.save();
      const pulse = 1 + Math.sin(this.time * 4.5) * 0.04;
      ctx.strokeStyle = 'rgba(255, 77, 109, 0.72)';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.ellipse(hx, hy, 134 * pulse, 92 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Depth-sort raid allies + colossal Central Boss
      const plazaActors = [
        ...sim.plazaRaid.allies.map(a => ({ u: a, side: 'ally', sc: 1.0 })),
        { u: boss, side: 'enemy', sc: 1.38 },
      ].sort((a, b) => a.u.y - b.u.y);
      for (const item of plazaActors) {
        this._drawMonsterSprite(ctx, item.u, item.side, false, false, false, false, item.sc);
      }

      // Boss Raid CTA pill beneath the hexagram circle!
      if (!sim.plazaRaid.active) {
        const cta = `⚔ 点击霸主讨伐 · 奖 ${boss.goldReward}G + ${boss.berryReward}灵果`;
        ctx.save();
        ctx.font = '800 11px "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(cta).width + 18;
        ctx.fillStyle = 'rgba(66, 12, 24, 0.92)';
        ctx.fillRect(hx - tw * 0.5, hy + 86, tw, 22);
        ctx.strokeStyle = '#ff758f';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(hx - tw * 0.5, hy + 86, tw, 22);
        ctx.fillStyle = '#ffe5ec';
        ctx.textAlign = 'center';
        ctx.fillText(cta, hx, hy + 101);
        ctx.restore();
      }
    } else {
      const doneTxt = `🏆 已斩杀第 ${sim.plazaBossTier} 阶霸主 · 下波苏醒更强首领！`;
      ctx.save();
      ctx.font = '800 12px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(doneTxt).width + 18;
      ctx.fillStyle = 'rgba(18, 36, 26, 0.88)';
      ctx.fillRect(hx - tw * 0.5, hy - 12, tw, 24);
      ctx.strokeStyle = '#6ee7b7';
      ctx.strokeRect(hx - tw * 0.5, hy - 12, tw, 24);
      ctx.fillStyle = '#a7f3d0';
      ctx.textAlign = 'center';
      ctx.fillText(doneTxt, hx, hy + 4);
      ctx.restore();
    }

    this._drawVfx(ctx, sim.plazaRaid);

    // 2. 7 ROTATING MEGA EVOLUTION PEDESTALS ("特定的精灵升满 · 每波刷新 · 看到有的才能超级进化!")
    if (sim.config.megaAltar && sim.megaOffers.length === 7) {
      for (let i = 0; i < 7; i++) {
        const offer = sim.megaOffers[i];
        const ped = PLAZA_PEDESTALS[i];
        const megaDef = UNITS[offer.megaId];
        if (!megaDef) continue;
        const matched = Boolean(sim.findMaxedMatchForAltar(sim.human, offer.needId));

        if (matched) {
          ctx.save();
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(ped.x, ped.y + 4, 42, 22, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        this._drawMonsterSprite(ctx, {
          typeId: offer.megaId,
          x: ped.x,
          y: ped.y - 16,
          hp: megaDef.hp,
          maxHp: megaDef.hp,
          animSeed: i * 1.4,
          hitFlash: 0,
          skipLabel: true,
        }, 'wild', matched, false, false, false, 0.82);

        // Crisp 2-line pedestal plaque: Top = MEGA Name, Bottom = Required Lv.100 MAX unit (or Click to MEGA!)
        const topTxt = `🌟${megaDef.name.replace('MEGA·', '')}`;
        const botTxt = matched ? '⚡点击立即超进!' : `需满级:${offer.needName}`;
        ctx.save();
        ctx.font = '800 9.5px "Microsoft YaHei", sans-serif';
        const tw = Math.max(ctx.measureText(topTxt).width, ctx.measureText(botTxt).width) + 12;
        ctx.fillStyle = matched ? 'rgba(68, 18, 92, 0.94)' : 'rgba(9, 14, 22, 0.88)';
        ctx.fillRect(ped.x - tw * 0.5, ped.y + 10, tw, 25);
        ctx.strokeStyle = matched ? '#ffe066' : 'rgba(192, 132, 252, 0.55)';
        ctx.lineWidth = matched ? 1.5 : 1;
        ctx.strokeRect(ped.x - tw * 0.5, ped.y + 10, tw, 25);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe066';
        ctx.fillText(topTxt, ped.x, ped.y + 20);
        ctx.fillStyle = matched ? '#7ef2a6' : '#cbd5e1';
        ctx.fillText(botTxt, ped.x, ped.y + 31);
        ctx.restore();
      }
    }

    // 3. Hidden Mystic Egg (if secretly tucked in Central Plaza — subtle, NO billboard!)
    if (sim.mysticEgg && sim.mysticEgg.active && sim.mysticEgg.zone === 'plaza') {
      this._drawHiddenMysticEgg(ctx, sim.mysticEgg.x, sim.mysticEgg.y);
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

    // Central Plaza
    ctx.fillStyle = '#1b242e';
    ctx.fillRect(6, 54, W - 12, 44);
    ctx.fillStyle = sim.plazaBoss && sim.plazaBoss.alive ? '#6b182c' : '#294c34';
    ctx.beginPath();
    ctx.arc(W * 0.42, H * 0.5, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sim.plazaBoss && sim.plazaBoss.alive ? '#ff99ac' : 'rgba(130, 200, 145, 0.78)';
    ctx.font = '800 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(sim.plazaBoss && sim.plazaBoss.alive ? 'BOSS' : 'PLAZA', W * 0.42, H * 0.5 + 3);

    // Right 7-Pedestal MEGA Altar
    ctx.fillStyle = '#3b1c5a';
    ctx.fillRect(W - 26, 57, 19, 38);
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = 1;
    ctx.strokeRect(W - 26, 57, 19, 38);
    ctx.fillStyle = '#ffe066';
    ctx.font = '800 7px sans-serif';
    ctx.fillText('超进', W - 16.5, 79);

    // 10 lanes (NO Egg spoiler dot — player must scout lanes & Plaza manually!)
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
  }

  minimapClickToTarget(mx, my) {
    if (my >= 52 && my <= 100) return { camMode: 'plaza' };
    const col = Math.max(0, Math.min(4, Math.floor((mx - 5) / 28)));
    const isTop = my < 52;
    return { camMode: 'lane', viewLaneIdx: isTop ? col : 5 + col };
  }
}
