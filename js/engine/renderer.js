import { ELEMENTS, ROW_INFO, UNITS } from '../data/creatures.js';
import { assets, getSpriteKeyForUnit } from './assets.js';
import {
  LANE_W,
  LANE_H,
  ZONES,
  PLAYER_BIOMES,
  WORLD_W,
  WORLD_H,
  LANE_RECTS,
  PLAZA_STRIP_RECT,
  PLAZA_CORE_RECT,
  PLAZA_HEX_WORLD,
  PLAZA_PEDESTALS_WORLD,
  zoneLocalToWorld,
} from './world_layout.js';
import {
  drawGroundDecals,
  drawProjectiles,
  drawForegroundVfx,
  drawUnitStatusOverlays,
} from './vfx.js';

export {
  LANE_W,
  LANE_H,
  ZONES,
  PLAYER_BIOMES,
  WORLD_W,
  WORLD_H,
  LANE_RECTS,
  PLAZA_STRIP_RECT,
  PLAZA_CORE_RECT,
  PLAZA_HEX_WORLD,
  PLAZA_PEDESTALS_WORLD,
  zoneLocalToWorld,
};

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

    this.viewW = 1;
    this.viewH = 1;
    this.isPortrait = false;

    // Unified Isotropic Full-World Camera (center worldX, worldY + uniform CSS px / world-unit scale)
    this.camX = LANE_RECTS[0].cx;
    this.camY = LANE_RECTS[0].cy;
    this.camScale = 0.65;
    this.laneFitScale = 0.65;
    this.plazaFitScale = 0.45;
    this.fullWorldScale = 0.14;
    this.minScale = 0.12;
    this.maxScale = 1.8;

    // Back-compat exposed transform values (for screenToWorld / sprite aspect math)
    this.scaleX = 0.65;
    this.scaleY = 0.65;
    this.offsetX = 0;
    this.offsetY = 0;

    // Smooth camera glide target { x, y, scale }
    this.glideTarget = null;
    this._initializedCamera = false;

    this.time = 0;
    this.shake = 0;

    this.embers = Array.from({ length: 24 }, () => ({
      x: Math.random() * WORLD_W,
      y: Math.random() * WORLD_H,
      vx: (Math.random() - 0.5) * 18,
      vy: -12 - Math.random() * 18,
      r: 1.6 + Math.random() * 2.0,
      a: 0.2 + Math.random() * 0.35,
    }));

    this.resize();
  }

  triggerShake(amount = 6) {
    this.shake = Math.max(this.shake, amount);
  }

  _getHudInsets() {
    if (this.isPortrait) {
      return { top: 0, bottom: 0, left: 0, right: 0 };
    }
    if (this.viewH <= 540) {
      // Phone Landscape: compact top plaque (~34px) + right floating medallion pill (~64px), open bottom
      return { top: 36, bottom: 8, left: 12, right: 66 };
    }
    // iPad Landscape / Desktop: top plaque (~44px) + floating centered bottom dock (~86px)
    return { top: 44, bottom: 86, left: 16, right: 16 };
  }

  _applyHudCenterOffset(wx, wy, scale) {
    const ins = this._getHudInsets();
    const s = Math.max(0.05, scale);
    return {
      x: wx + ((ins.right - ins.left) * 0.5) / s,
      y: wy + ((ins.bottom - ins.top) * 0.5) / s,
    };
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    if (rect.width < 16 || rect.height < 16) return;

    const rw = Math.max(1, rect.width);
    const rh = Math.max(1, rect.height);

    const prevInit = this._initializedCamera;
    const prevWasOverview = prevInit && this.isNearFullWorld();
    const prevFocus = prevInit ? this.getFocusedZone() : null;
    const prevLaneFit = Math.max(0.01, this.laneFitScale);
    const prevPlazaFit = Math.max(0.01, this.plazaFitScale);
    const prevLaneRatio = this.camScale / prevLaneFit;
    const prevPlazaRatio = this.camScale / prevPlazaFit;
    const prevGlideRatio = this.glideTarget ? (this.glideTarget.scale / prevLaneFit) : null;

    this.viewW = rw;
    this.viewH = rh;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(rw * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(rh * this.dpr));
    this.isPortrait = rw / rh < 1.05;

    const ins = this._getHudInsets();
    const usableW = Math.max(160, rw - ins.left - ins.right);
    const usableH = Math.max(120, rh - ins.top - ins.bottom);

    // Exact reference scales inside the clear playable HUD safe band
    this.fullWorldScale = Math.min((usableW - 12) / WORLD_W, (usableH - 12) / WORLD_H);
    this.laneFitScale = Math.min(usableW / (LANE_W + 14), usableH / (LANE_H + 10));
    // Fits Hexagram + ALL 7 MEGA Pedestals (x = PLAZA_CORE_RECT.x + 255 .. + 1235 -> ~990px wide, 680px tall)
    this.plazaFitScale = Math.min(usableW / 1015, usableH / 695);

    this.minScale = this.fullWorldScale * 0.94;
    this.maxScale = Math.max(this.laneFitScale * 2.6, 1.55);

    if (!this._initializedCamera) {
      this._initializedCamera = true;
      this.camScale = this.laneFitScale;
      const c = this._applyHudCenterOffset(LANE_RECTS[0].cx, LANE_RECTS[0].cy, this.camScale);
      this.camX = c.x;
      this.camY = c.y;
    } else if (prevWasOverview) {
      this.camScale = this.fullWorldScale;
      const c = this._applyHudCenterOffset(WORLD_W * 0.5, WORLD_H * 0.5, this.camScale);
      this.camX = c.x;
      this.camY = c.y;
    } else if (prevFocus && prevFocus.mode === 'plaza' && prevPlazaRatio >= 0.8 && prevPlazaRatio <= 1.3) {
      this.camScale = prevPlazaRatio * this.plazaFitScale;
      const c = this._applyHudCenterOffset(PLAZA_CORE_RECT.x + 742, PLAZA_CORE_RECT.y + PLAZA_CORE_RECT.h * 0.5, this.camScale);
      this.camX = c.x;
      this.camY = c.y;
    } else {
      this.camScale = prevLaneRatio * this.laneFitScale;
      // Keep focused lane optically centered across portrait <-> landscape rotations!
      if (this._intendedFocus && this._intendedFocus.mode === 'lane') {
        const r = LANE_RECTS[this._intendedFocus.laneIdx] || LANE_RECTS[0];
        const c = this._applyHudCenterOffset(r.cx, r.cy, this.camScale);
        this.camX = c.x;
        this.camY = c.y;
      }
    }

    if (this.glideTarget && prevGlideRatio !== null) {
      this.glideTarget.scale = Math.max(this.minScale, Math.min(this.maxScale, prevGlideRatio * this.laneFitScale));
    }

    this._clampCamera();
  }

  _clampCamera() {
    this.camScale = Math.max(this.minScale, Math.min(this.maxScale, this.camScale));
    const ins = this._getHudInsets();
    const halfVisW = (this.viewW * 0.5) / this.camScale;
    const halfVisH = (this.viewH * 0.5) / this.camScale;
    const hudShiftX = ((ins.right - ins.left) * 0.5) / this.camScale;
    const hudShiftY = ((ins.bottom - ins.top) * 0.5) / this.camScale;

    // Keep world continent flush to viewport safe margins — zero dead black void on edge lanes (P1/P5/P6/P10)!
    const minX = halfVisW - (ins.left + 8) / this.camScale;
    const maxX = WORLD_W - halfVisW + (ins.right + 8) / this.camScale;
    if (minX >= maxX) {
      this.camX = WORLD_W * 0.5 + hudShiftX;
    } else {
      this.camX = Math.max(minX, Math.min(maxX, this.camX));
    }

    if (halfVisH * 2 >= WORLD_H + 120) {
      this.camY = WORLD_H * 0.5 + hudShiftY;
    } else {
      const minY = Math.min(LANE_RECTS[0].cy + hudShiftY - 40, halfVisH - 48);
      const maxY = Math.max(LANE_RECTS[5].cy + hudShiftY + 40, WORLD_H - halfVisH + 48);
      this.camY = Math.max(minY, Math.min(maxY, this.camY));
    }

    this.scaleX = this.camScale;
    this.scaleY = this.camScale;
    this.offsetX = this.viewW * 0.5 - this.camX * this.camScale;
    this.offsetY = this.viewH * 0.5 - this.camY * this.camScale;
  }

  focusLane(laneIdx, instant = false) {
    const safeIdx = Math.max(0, Math.min(9, laneIdx));
    const r = LANE_RECTS[safeIdx] || LANE_RECTS[0];
    this._intendedFocus = { mode: 'lane', laneIdx: safeIdx };
    const c = this._applyHudCenterOffset(r.cx, r.cy, this.laneFitScale);
    const target = { x: c.x, y: c.y, scale: this.laneFitScale };
    if (instant) {
      this.glideTarget = null;
      this.camX = target.x;
      this.camY = target.y;
      this.camScale = target.scale;
      this._clampCamera();
    } else {
      this.glideTarget = target;
    }
  }

  focusPlaza(instant = false) {
    // Centered neatly across Hexagram Circle + 7 MEGA Pedestals inside PLAZA_CORE_RECT
    this._intendedFocus = { mode: 'plaza', laneIdx: -1 };
    const c = this._applyHudCenterOffset(PLAZA_CORE_RECT.x + 742, PLAZA_CORE_RECT.y + PLAZA_CORE_RECT.h * 0.5, this.plazaFitScale);
    const target = { x: c.x, y: c.y, scale: this.plazaFitScale };
    if (instant) {
      this.glideTarget = null;
      this.camX = target.x;
      this.camY = target.y;
      this.camScale = target.scale;
      this._clampCamera();
    } else {
      this.glideTarget = target;
    }
  }

  focusFullWorld(instant = false) {
    this._intendedFocus = { mode: 'overview', laneIdx: -1 };
    const c = this._applyHudCenterOffset(WORLD_W * 0.5, WORLD_H * 0.5, this.fullWorldScale);
    const target = { x: c.x, y: c.y, scale: this.fullWorldScale };
    if (instant) {
      this.glideTarget = null;
      this.camX = target.x;
      this.camY = target.y;
      this.camScale = target.scale;
      this._clampCamera();
    } else {
      this.glideTarget = target;
    }
  }

  focusWorldPoint(wx, wy, desiredScale = null, instant = false) {
    this._intendedFocus = null;
    const target = {
      x: wx,
      y: wy,
      scale: desiredScale !== null ? Math.max(this.minScale, Math.min(this.maxScale, desiredScale)) : this.camScale,
    };
    if (instant) {
      this.glideTarget = null;
      this.camX = target.x;
      this.camY = target.y;
      this.camScale = target.scale;
      this._clampCamera();
    } else {
      this.glideTarget = target;
    }
  }

  // Smooth zoom around an exact screen cursor / 2-finger midpoint!
  setZoomScale(nextScale, pivotClientX = null, pivotClientY = null) {
    this.glideTarget = null;
    const clamped = Math.max(this.minScale, Math.min(this.maxScale, nextScale));
    if (Math.abs(clamped - this.camScale) < 0.0005) return this.camScale;

    const rect = this.canvas.getBoundingClientRect();
    const px = pivotClientX !== null ? (pivotClientX - rect.left) : (this.viewW * 0.5);
    const py = pivotClientY !== null ? (pivotClientY - rect.top) : (this.viewH * 0.5);

    const worldX = (px - this.offsetX) / this.camScale;
    const worldY = (py - this.offsetY) / this.camScale;

    this.camScale = clamped;
    this.camX = worldX - (px - this.viewW * 0.5) / this.camScale;
    this.camY = worldY - (py - this.viewH * 0.5) / this.camScale;
    this._clampCamera();
    return this.camScale;
  }

  zoomByFactor(factor, pivotClientX = null, pivotClientY = null) {
    return this.setZoomScale(this.camScale * factor, pivotClientX, pivotClientY);
  }

  panByScreenDelta(dx, dy) {
    this.glideTarget = null;
    this._intendedFocus = null;
    this.camX -= dx / this.camScale;
    this.camY -= dy / this.camScale;
    this._clampCamera();
  }

  getZoomRatio() {
    return this.camScale / Math.max(0.01, this.laneFitScale);
  }

  isNearFullWorld() {
    return this.camScale <= this.fullWorldScale * 1.25;
  }

  getVisibleWorldBounds() {
    const halfW = (this.viewW * 0.5) / this.camScale;
    const halfH = (this.viewH * 0.5) / this.camScale;
    return {
      left: this.camX - halfW,
      right: this.camX + halfW,
      top: this.camY - halfH,
      bottom: this.camY + halfH,
    };
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.offsetX) / this.camScale,
      y: (clientY - rect.top - this.offsetY) / this.camScale,
    };
  }

  worldToScreen(wx, wy) {
    return {
      x: this.offsetX + wx * this.camScale,
      y: this.offsetY + wy * this.camScale,
    };
  }

  // Determine what region the camera center is currently focused on (for smart HUD labels)
  getFocusedZone() {
    if (this.isNearFullWorld()) return { mode: 'overview', laneIdx: -1 };
    if (this._intendedFocus) {
      const vis = this.getVisibleWorldBounds();
      if (this._intendedFocus.mode === 'lane') {
        const r = LANE_RECTS[this._intendedFocus.laneIdx];
        if (r && r.cx >= vis.left && r.cx <= vis.right && r.cy >= vis.top && r.cy <= vis.bottom) {
          return this._intendedFocus;
        }
      } else if (this._intendedFocus.mode === 'plaza') {
        const pcx = PLAZA_CORE_RECT.x + 742;
        const pcy = PLAZA_CORE_RECT.y + PLAZA_CORE_RECT.h * 0.5;
        if (pcx >= vis.left && pcx <= vis.right && pcy >= vis.top && pcy <= vis.bottom) {
          return this._intendedFocus;
        }
      }
    }
    for (const r of LANE_RECTS) {
      if (this.camX >= r.x - 16 && this.camX <= r.x + r.w + 16 && this.camY >= r.y - 16 && this.camY <= r.y + r.h + 16) {
        return { mode: 'lane', laneIdx: r.idx };
      }
    }
    if (this.camY >= PLAZA_STRIP_RECT.y - 24 && this.camY <= PLAZA_STRIP_RECT.y + PLAZA_STRIP_RECT.h + 24) {
      return { mode: 'plaza', laneIdx: -1 };
    }
    return { mode: 'overview', laneIdx: -1 };
  }

  render(sim, viewState, dt) {
    this._currentSim = sim;
    this.time += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 24);

    // Smooth camera glide animation
    if (this.glideTarget) {
      const k = 1 - Math.exp(-11 * Math.min(0.05, dt));
      this.camX += (this.glideTarget.x - this.camX) * k;
      this.camY += (this.glideTarget.y - this.camY) * k;
      this.camScale += (this.glideTarget.scale - this.camScale) * k;
      const done = Math.hypot(this.glideTarget.x - this.camX, this.glideTarget.y - this.camY) < 1.5
        && Math.abs(this.glideTarget.scale - this.camScale) < 0.002;
      if (done) {
        this.camX = this.glideTarget.x;
        this.camY = this.glideTarget.y;
        this.camScale = this.glideTarget.scale;
        this.glideTarget = null;
      }
      this._clampCamera();
    }

    const ctx = this.ctx;
    const cw = this.canvas.width / this.dpr;
    const ch = this.canvas.height / this.dpr;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Deep dark obsidian abyss void outside the world map
    ctx.fillStyle = '#070b11';
    ctx.fillRect(0, 0, cw, ch);

    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    ctx.translate(this.offsetX + sx, this.offsetY + sy);
    ctx.scale(this.camScale, this.camScale);

    const vis = this.getVisibleWorldBounds();
    const isOverview = this.camScale < this.laneFitScale * 0.48;

    // 1. Unified World Continent Base & Glowing Conduits between Central Plaza & all 10 Arenas
    this._drawWorldContinentBase(ctx, sim, vis);

    // 2. Central Relic Plaza Strip (frustum-culled)
    if (
      vis.right >= PLAZA_STRIP_RECT.x - 40 && vis.left <= PLAZA_STRIP_RECT.x + PLAZA_STRIP_RECT.w + 40 &&
      vis.bottom >= PLAZA_STRIP_RECT.y - 40 && vis.top <= PLAZA_STRIP_RECT.y + PLAZA_STRIP_RECT.h + 40
    ) {
      this._renderPlazaWorld(ctx, sim, isOverview);
    }

    // 3. All 10 Distinct-Biome Player Arenas (strictly frustum-culled for 60 FPS!)
    for (let i = 0; i < 10; i++) {
      const r = LANE_RECTS[i];
      if (vis.right < r.x - 30 || vis.left > r.x + r.w + 30 || vis.bottom < r.y - 30 || vis.top > r.y + r.h + 30) {
        continue;
      }
      ctx.save();
      ctx.translate(r.x, r.y);
      this._renderLane(ctx, sim, i, viewState, isOverview);
      ctx.restore();
    }

    // 4. Wave 10+ Crimson Boss Invasion Energy Beams radiating from Central Hexagram into ALL alive arenas!
    if (sim.bossInvasionPulse > 0) {
      this._drawBossInvasionBeams(ctx, sim);
    }

    // 5. Hidden Mystic Egg rendered directly in Unified World Coordinates (subtle, NO spoiler!)
    if (sim.mysticEgg && sim.mysticEgg.active) {
      const ew = zoneLocalToWorld(sim.mysticEgg.zone, sim.mysticEgg.x, sim.mysticEgg.y);
      if (ew.x >= vis.left - 40 && ew.x <= vis.right + 40 && ew.y >= vis.top - 40 && ew.y <= vis.bottom + 40) {
        this._drawHiddenMysticEgg(ctx, ew.x, ew.y);
      }
    }

    // 6. Subtle floating embers across visible world
    if (!isOverview) {
      this._drawEmbers(ctx, dt, vis);
    }

    ctx.restore();

    this._renderMinimap(sim);
  }

  _drawWorldContinentBase(ctx, sim, vis) {
    // Rich obsidian continent slab with burnished antique-brass double border
    const grad = ctx.createRadialGradient(WORLD_W * 0.5, WORLD_H * 0.5, 220, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W * 0.65);
    grad.addColorStop(0, '#141d28');
    grad.addColorStop(1, '#090e16');
    ctx.fillStyle = grad;
    ctx.fillRect(24, 24, WORLD_W - 48, WORLD_H - 48);

    ctx.strokeStyle = 'rgba(214, 174, 92, 0.42)';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, WORLD_W - 48, WORLD_H - 48);
    ctx.strokeStyle = 'rgba(255, 224, 148, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, WORLD_W - 72, WORLD_H - 72);

    // Ornate stone causeway bridges linking each of the 10 Arenas to Central Relic Boulevard
    const hasBoss = Boolean(sim.plazaBoss && sim.wave >= sim.bossUnlockWave);
    for (let i = 0; i < 10; i++) {
      const r = LANE_RECTS[i];
      const bx = r.cx;
      const by1 = r.row === 0 ? r.y + r.h : PLAZA_STRIP_RECT.y + PLAZA_STRIP_RECT.h;
      const by2 = r.row === 0 ? PLAZA_STRIP_RECT.y : r.y;
      const topY = Math.min(by1, by2);
      const h = Math.abs(by2 - by1);
      ctx.fillStyle = '#1c2633';
      ctx.fillRect(bx - 48, topY, 96, h);
      ctx.strokeStyle = 'rgba(214, 174, 92, 0.44)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(bx - 48, topY, 96, h);
      ctx.strokeStyle = hasBoss ? 'rgba(255, 86, 108, 0.62)' : 'rgba(214, 174, 92, 0.34)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx, by1);
      ctx.lineTo(bx, by2);
      ctx.stroke();
    }
  }

  _drawBossInvasionBeams(ctx, sim) {
    const alpha = Math.min(1, sim.bossInvasionPulse / 1.4);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of sim.players) {
      if (p.dead) continue;
      const r = LANE_RECTS[p.idx];
      const tx = r.x + LANE_W * 0.5;
      const ty = r.y + ZONES.enemySpawnBottom - 6;
      ctx.strokeStyle = `rgba(255, 59, 92, ${alpha * 0.72})`;
      ctx.lineWidth = 8 * alpha;
      ctx.beginPath();
      ctx.moveTo(PLAZA_HEX_WORLD.x, PLAZA_HEX_WORLD.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 210, 140, ${alpha * 0.85})`;
      ctx.lineWidth = 2.5 * alpha;
      ctx.beginPath();
      ctx.moveTo(PLAZA_HEX_WORLD.x, PLAZA_HEX_WORLD.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawEmbers(ctx, dt, vis) {
    ctx.save();
    for (const e of this.embers) {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.y < 0) { e.y = WORLD_H; e.x = Math.random() * WORLD_W; }
      if (e.x < 0) e.x = WORLD_W;
      if (e.x > WORLD_W) e.x = 0;
      if (e.x < vis.left || e.x > vis.right || e.y < vis.top || e.y > vis.bottom) continue;
      ctx.fillStyle = `rgba(255, 198, 102, ${e.a * (0.65 + Math.sin(this.time * 4 + e.x) * 0.35)})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderLane(ctx, sim, laneIdx, viewState, isOverview) {
    const player = sim.players[laneIdx];
    const biome = PLAYER_BIOMES[laneIdx] || PLAYER_BIOMES[0];

    // 1. Unique Painted Dark-Fantasy Biome Backdrop (10 distinct scenes!)
    const bgImg = assets.getBiomeBg(laneIdx);
    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, LANE_W, LANE_H);
    } else {
      ctx.fillStyle = biome.floorTint;
      ctx.fillRect(0, 0, LANE_W, LANE_H);
    }

    // Crisp Colored Player Territory Border Frame
    const isHumanLane = player.isHuman;
    ctx.strokeStyle = isHumanLane ? '#ffe066' : PLAYER_COLORS[laneIdx];
    ctx.lineWidth = isOverview ? 8 : (isHumanLane ? 4 : 2.5);
    ctx.strokeRect(1.5, 1.5, LANE_W - 3, LANE_H - 3);

    if (!isOverview) {
      if (sim.phase === 'prep' && isHumanLane && (viewState.draggingUid || viewState.selectedOwnedId)) {
        const activeUid = viewState.draggingUid || viewState.selectedOwnedId;
        const activeUnit = player.owned.find(o => o.uid === activeUid);
        const activeDef = activeUnit ? UNITS[activeUnit.typeId] : null;
        if (activeUnit && activeDef) {
          this._drawFormationGuidance(ctx, activeUnit, activeDef, Boolean(viewState.draggingUid));
        }
      }

      this._drawDefenseWarningLine(ctx, sim.phase === 'battle', sim.wave >= sim.bossUnlockWave);

      for (let i = 0; i < 2; i++) {
        this._drawFinderRuneOverlay(ctx, ZONES.totems[i].x, ZONES.totems[i].y, player.finders[i], i + 1);
      }

      drawGroundDecals(ctx, player.vfx, this.time);
    }

    // Depth-sorted Stationary Animated Wild Creatures in Upper Wild Pen
    const sortedWilds = [...player.wilds].sort((a, b) => a.y - b.y);
    for (const w of sortedWilds) {
      const isSelected = isHumanLane && viewState.selectedWildId === w.uid;
      this._drawMonsterSprite(ctx, w, 'wild', isSelected, false, false, false, 1.0, isOverview);
    }

    // Depth-sorted Battle Courtyard Armies
    if (sim.phase === 'prep') {
      const sortedOwned = [...player.owned].sort((a, b) => a.y - b.y);
      for (const u of sortedOwned) {
        const isSel = isHumanLane && viewState.selectedOwnedId === u.uid;
        const isDrag = isHumanLane && viewState.draggingUid === u.uid;
        const uDef = UNITS[u.typeId];
        const nextId = uDef?.next?.[0];
        const canEvolve = Boolean(!isOverview && isHumanLane && nextId && UNITS[nextId] && player.gold >= UNITS[nextId].cost);
        const canMega = Boolean(!isOverview && isHumanLane && uDef?.isMaxNormal && sim.getMegaOfferForUnit(u.typeId));
        this._drawMonsterSprite(ctx, u, 'ally', isSel, isDrag, canEvolve, canMega, 1.0, isOverview);
      }
    } else {
      const actors = [
        ...player.clones.map(u => ({ u, side: 'ally' })),
        ...player.enemies.map(u => ({ u, side: 'enemy' })),
      ].sort((a, b) => a.u.y - b.u.y);
      for (const item of actors) {
        const sc = item.u.isPlazaBoss ? 1.38 : 1.0;
        this._drawMonsterSprite(ctx, item.u, item.side, false, false, false, false, sc, isOverview);
      }
    }

    if (!isOverview) {
      this._drawVfx(ctx, player);
    } else if (sim.phase === 'battle') {
      drawProjectiles(ctx, player.projectiles, this.time);
    }

    // Subtle widescreen landscape spotlight: gently dim neighbor arenas when viewing home lane so your own castle pops!
    const homeLandscapeSpotlight = !this.isPortrait && !isOverview && !isHumanLane && !player.dead
      && this._intendedFocus && this._intendedFocus.mode === 'lane' && this._intendedFocus.laneIdx === sim.humanIdx;
    if (homeLandscapeSpotlight) {
      ctx.fillStyle = 'rgba(5, 8, 16, 0.24)';
      ctx.fillRect(0, 0, LANE_W, LANE_H);
    } else if (!this.isPortrait && !isOverview && isHumanLane) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.48)';
      ctx.lineWidth = 7;
      ctx.strokeRect(4, 4, LANE_W - 8, LANE_H - 8);
      ctx.restore();
    }

    // Top Territory & Biome Crest Header (extra large & readable when zoomed out to Full Map!)
    this._drawArenaHeaderPlaque(ctx, player, biome, isOverview);

    if (player.dead) {
      ctx.fillStyle = 'rgba(6, 9, 13, 0.65)';
      ctx.fillRect(0, 0, LANE_W, LANE_H);
      ctx.fillStyle = '#ff6b6b';
      ctx.font = isOverview ? '900 44px "Microsoft YaHei", sans-serif' : '800 30px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('防线崩溃 · 已淘汰', LANE_W * 0.5, LANE_H * 0.52);
    }
  }

  _drawArenaHeaderPlaque(ctx, player, biome, isOverview) {
    ctx.save();
    if (isOverview) {
      // Big clear scouting banner visible when viewing the entire 10-player map!
      const bh = 66;
      ctx.fillStyle = player.isHuman ? 'rgba(68, 42, 10, 0.92)' : 'rgba(9, 14, 22, 0.88)';
      ctx.fillRect(10, 10, LANE_W - 20, bh);
      ctx.strokeStyle = player.isHuman ? '#ffe066' : PLAYER_COLORS[player.idx];
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, LANE_W - 20, bh);

      ctx.textAlign = 'left';
      ctx.fillStyle = player.isHuman ? '#ffe066' : '#f1f5f9';
      ctx.font = '900 28px "Microsoft YaHei", sans-serif';
      ctx.fillText(`P${player.idx + 1} ${player.isHuman ? '★我方' : player.name} · ${biome.name}`, 24, 52);

      ctx.textAlign = 'right';
      ctx.fillStyle = player.dead ? '#ff6b6b' : '#7ef2a6';
      ctx.font = '900 26px "Microsoft YaHei", sans-serif';
      ctx.fillText(player.dead ? '☠淘汰' : `♥${player.lives} ⚔${player.owned.length}`, LANE_W - 24, 52);
    } else {
      // Sleek non-intrusive biome nameplate pinned right at top rim
      const title = `P${player.idx + 1} ${player.isHuman ? '我方' : player.name} · ${biome.name}  ♥${player.lives}`;
      ctx.font = '800 12px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(title).width + 22;
      ctx.fillStyle = player.isHuman ? 'rgba(46, 26, 8, 0.88)' : 'rgba(9, 14, 22, 0.84)';
      ctx.fillRect(LANE_W * 0.5 - tw * 0.5, 10, tw, 22);
      ctx.strokeStyle = player.isHuman ? '#ffe066' : biome.accent;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(LANE_W * 0.5 - tw * 0.5, 10, tw, 22);
      ctx.fillStyle = player.isHuman ? '#ffe066' : '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.fillText(title, LANE_W * 0.5, 25);
    }
    ctx.restore();
  }

  _drawFormationGuidance(ctx, unit, def, isDragging) {
    const recRow = def.row || 'mid';
    const bands = [
      { key: 'back',  y1: ZONES.rowBack.y1 - 6,  y2: ZONES.rowBack.y2 + 4,  label: '🏹 后排：远程输出 / 治疗辅助', color: '192, 132, 252' },
      { key: 'mid',   y1: ZONES.rowMid.y1 - 4,   y2: ZONES.rowMid.y2 + 4,   label: '⚔ 中排：群攻雷网 / 刺客 / 光环', color: '251, 191, 36' },
      { key: 'front', y1: ZONES.rowFront.y1 - 4, y2: ZONES.rowFront.y2 + 8, label: '🛡️ 前排：重甲肉盾 / 反冻冰凰 / 自爆', color: '96, 165, 250' },
    ];
    ctx.save();
    for (const b of bands) {
      const isRec = b.key === recRow;
      if (!isDragging && !isRec) continue;
      ctx.fillStyle = `rgba(${b.color}, ${isRec ? 0.15 : 0.04})`;
      ctx.strokeStyle = `rgba(${b.color}, ${isRec ? 0.68 : 0.22})`;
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

  _drawDefenseWarningLine(ctx, inBattle, bossActive) {
    const y = ZONES.battleTop - 4;
    const alpha = inBattle ? 0.72 + Math.sin(this.time * 7) * 0.24 : 0.34;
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
    const txt = bossActive ? '⚠ 漏怪-1 · 霸主突防重创 ⚠' : '⚠ 漏怪 -1 命 ⚠';
    ctx.font = '800 10.5px "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(txt).width + 18;
    ctx.fillStyle = 'rgba(24, 9, 11, 0.88)';
    ctx.fillRect(cx - tw * 0.5, y - 10, tw, 18);
    ctx.strokeStyle = inBattle ? '#ff6b6b' : 'rgba(198, 100, 90, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cx - tw * 0.5, y - 10, tw, 18);
    ctx.fillStyle = '#ffb3b3';
    ctx.textAlign = 'center';
    ctx.fillText(txt, cx, y + 3);
    ctx.restore();
  }

  _drawFinderRuneOverlay(ctx, x, y, elKey, idx) {
    const el = elKey === 'random'
      ? { zh: '随机', color: '#e6c373', icon: '✦' }
      : (ELEMENTS[elKey] || { zh: '随机', color: '#e6c373', icon: '✦' });

    ctx.save();
    const pulse = 0.62 + Math.sin(this.time * 3.2 + idx) * 0.24;
    ctx.globalAlpha = 0.34 * pulse;
    ctx.fillStyle = el.color;
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = el.color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, 9.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = el.color;
    ctx.beginPath();
    ctx.arc(x, y, 3.8, 0, Math.PI * 2);
    ctx.fill();

    const txt = `搜寻${idx}·${el.zh}`;
    ctx.font = '800 9px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(txt).width + 10;
    ctx.fillStyle = 'rgba(13, 12, 16, 0.9)';
    ctx.fillRect(x - tw * 0.5, y - 24, tw, 13);
    ctx.strokeStyle = elKey === 'random' ? 'rgba(214, 174, 92, 0.65)' : el.color;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(x - tw * 0.5, y - 24, tw, 13);
    ctx.fillStyle = '#f5ecd7';
    ctx.textAlign = 'center';
    ctx.fillText(txt, x, y - 14.5);
    ctx.restore();
  }

  // Cohesive 60 FPS Whole-Body Ground-Pivot Animation Engine (ZERO slice seams / ZERO head-leg detachment!)
  _drawAnimatedCreatureMesh(ctx, img, size, animStyle, t, seed, isMoving, walkPhase, isFrozen, attackSwing) {
    const half = size * 0.5;

    if (isFrozen) {
      ctx.drawImage(img, -half, -half, size, size);
      return;
    }

    // Pivot anchored cleanly near the creature's feet/base so swaying, leaning, and breathing stay 100% cohesive!
    const pivotY = half * 0.42;
    let sx = 1;
    let sy = 1;
    let rot = 0;
    let skewX = 0;
    let offY = 0;

    if (animStyle === 'winged') {
      const freq = isMoving ? 9.5 : (attackSwing > 0 ? 12.0 : 5.4);
      const beat = Math.sin(t * freq + seed);
      sx = 1 + beat * 0.065;
      sy = 1 - beat * 0.055;
      rot = Math.sin(t * 2.6 + seed) * (isMoving ? 0.09 : 0.05);
      offY = Math.sin(t * freq + seed - 0.6) * (size * 0.032);
    } else if (animStyle === 'flame_float') {
      const pulse = Math.sin(t * 4.6 + seed);
      sx = 1 - pulse * 0.045;
      sy = 1 + pulse * 0.055;
      skewX = Math.sin(t * 3.1 + seed) * 0.065;
      offY = Math.sin(t * 3.4 + seed) * (size * 0.025);
    } else if (animStyle === 'serpent') {
      const freq = isMoving ? 7.8 : 4.2;
      const wave = Math.sin(t * freq + seed);
      skewX = wave * (isMoving ? 0.12 : 0.075);
      sx = 1 + Math.cos(t * freq + seed) * 0.04;
      sy = 1 - Math.cos(t * freq + seed) * 0.035;
      rot = wave * 0.04;
    } else if (animStyle === 'mech_float') {
      const pulse = Math.sin(t * 5.8 + seed);
      rot = Math.sin(t * 2.6 + seed) * 0.10;
      sx = 1 + pulse * 0.038;
      sy = 1 - pulse * 0.032;
    } else if (animStyle === 'heavy') {
      const breath = Math.sin(t * 2.9 + seed);
      sx = 1 + breath * 0.036;
      sy = 1 - breath * 0.032;
      rot = Math.sin(t * 1.9 + seed) * (isMoving ? 0.07 : 0.032);
      skewX = Math.sin(t * 1.9 + seed) * 0.03;
    } else if (animStyle === 'agile') {
      const freq = isMoving ? 9.0 : 5.4;
      const bounce = Math.sin(t * freq + seed);
      sx = 1 - bounce * 0.042;
      sy = 1 + bounce * 0.048;
      skewX = Math.sin(t * (freq * 0.5) + seed) * (isMoving ? 0.10 : 0.065);
      offY = -Math.abs(bounce) * (size * (isMoving ? 0.035 : 0.02));
    } else {
      // QUADRUPED: Firmly grounded paws + cohesive chest breath + lively trot/gallop squash-and-stretch!
      if (isMoving) {
        const gallop = Math.sin(walkPhase);
        sx = 1 + gallop * 0.075;
        sy = 1 - gallop * 0.065;
        skewX = gallop * 0.06;
      } else {
        const breath = Math.sin(t * 3.8 + seed);
        sx = 1 + breath * 0.038;
        sy = 1 - breath * 0.034;
        skewX = Math.sin(t * 2.1 + seed) * 0.042;
      }
    }

    if (attackSwing > 0) {
      const strike = Math.sin(attackSwing * Math.PI);
      sx += strike * 0.09;
      sy -= strike * 0.06;
      skewX += strike * 0.10;
    }

    ctx.save();
    ctx.translate(0, pivotY + offY);
    if (skewX) ctx.transform(1, 0, skewX, 1, 0, 0);
    if (rot) ctx.rotate(rot);
    ctx.scale(sx, sy);
    ctx.drawImage(img, -half, -half - pivotY, size, size);
    ctx.restore();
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

  _drawMonsterSprite(ctx, u, side, isSelected, isDragging, canEvolve = false, canMega = false, scaleOverride = 1.0, isOverview = false) {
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

    // Fast 60 FPS LOD path when zoomed far out to Full World Overview (all 10 arenas visible!)
    if (isOverview) {
      if (u.isPlazaBoss || def.isMega) {
        ctx.strokeStyle = u.isPlazaBoss ? '#ff3b5c' : '#ffe066';
        ctx.lineWidth = u.isPlazaBoss ? 6 : 4;
        ctx.beginPath();
        ctx.arc(u.x, u.y, half * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (img) {
        ctx.drawImage(img, u.x - half, u.y - half, size, size);
      } else {
        ctx.fillStyle = atkEl.color;
        ctx.beginPath();
        ctx.arc(u.x, u.y, half * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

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

    // 6. Clutter-Free Minimal Badges (NO creature names on the battlefield — keeps late-game swarms ultra-clean!)
    if (!u.skipLabel) {
      const ly = y + half * 0.52 + 8;
      const canFamilyMega = this._currentSim
        ? this._currentSim.isFamilyMegaEligible(def.family)
        : Boolean(def.familyMegaId);

      if (isWild && !u.isPlazaBoss) {
        // Wild Pen: tiny price coin badge only (✦ marks THIS match's random 8 MEGA cores, ★ marks Mythics)
        const prefix = def.legendary ? '★' : (canFamilyMega ? '✦' : '');
        const pricePart = `${prefix}${def.catchCost}G`;
        ctx.font = (def.legendary || canFamilyMega)
          ? '800 9px "PingFang SC", "Microsoft YaHei", sans-serif'
          : '700 8px "PingFang SC", "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(pricePart).width + 7;
        const pillH = 11.5;
        const rx = x - tw * 0.5;
        const ry = ly - pillH + 2.5;

        ctx.fillStyle = def.legendary
          ? 'rgba(42, 24, 9, 0.92)'
          : (canFamilyMega ? 'rgba(30, 22, 10, 0.9)' : 'rgba(11, 12, 16, 0.78)');
        ctx.fillRect(rx, ry, tw, pillH);
        ctx.strokeStyle = def.legendary
          ? 'rgba(255, 220, 120, 0.9)'
          : (isSelected ? 'rgba(255, 224, 140, 0.92)' : (canFamilyMega ? 'rgba(234, 184, 78, 0.72)' : 'rgba(170, 152, 118, 0.25)'));
        ctx.lineWidth = (def.legendary || isSelected || canFamilyMega) ? 1.0 : 0.65;
        ctx.strokeRect(rx, ry, tw, pillH);

        ctx.textAlign = 'center';
        ctx.fillStyle = def.legendary ? '#ffe8a3' : (canFamilyMega ? '#ffd978' : '#e6c57a');
        ctx.fillText(pricePart, x, ly);
      } else if (u.isPlazaBoss || def.isMega || (side === 'ally' && def.isMaxNormal)) {
        // Battle / Prep: ZERO names on regular units; only crisp minimal crown/tier pips on Boss, MEGA, and Lv.100 allies!
        const badgeTxt = u.isPlazaBoss
          ? `☠ ${u.title || '魔窟霸主'}`
          : (def.isMega ? '★ MEGA' : (canFamilyMega ? '✦ Lv.100' : 'Lv.100'));
        ctx.font = (u.isPlazaBoss || def.isMega)
          ? '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif'
          : '800 8.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(badgeTxt).width + 8;
        const pillH = 12;
        const rx = x - tw * 0.5;
        const ry = ly - pillH + 2.5;
        ctx.fillStyle = u.isPlazaBoss ? 'rgba(64, 10, 20, 0.94)' : (def.isMega ? 'rgba(50, 28, 8, 0.92)' : 'rgba(14, 13, 18, 0.85)');
        ctx.fillRect(rx, ry, tw, pillH);
        ctx.strokeStyle = u.isPlazaBoss ? '#ff6b81' : (def.isMega ? '#ffe066' : 'rgba(222, 180, 92, 0.65)');
        ctx.lineWidth = (u.isPlazaBoss || def.isMega) ? 1.15 : 0.8;
        ctx.strokeRect(rx, ry, tw, pillH);
        ctx.fillStyle = u.isPlazaBoss ? '#ffccd5' : (def.isMega ? '#ffe89c' : '#f3d78a');
        ctx.textAlign = 'center';
        ctx.fillText(badgeTxt, x, ly);
      }
    }

    ctx.restore();
  }

  _drawVfx(ctx, laneOrEffects) {
    if (laneOrEffects.projectiles) {
      drawProjectiles(ctx, laneOrEffects.projectiles, this.time);
    }
    drawForegroundVfx(ctx, laneOrEffects.vfx);

    for (const ft of laneOrEffects.floatTexts) {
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
    // Gentle scale floor when zoomed out so keen eyes scanning the entire 10-biome map can spot it without any cheat beacon!
    const visBoost = Math.max(1.0, Math.min(2.25, 0.52 / Math.max(0.08, this.camScale)));
    const wobble = Math.sin(this.time * 4.5) * 0.08;
    const shimmer = 0.24 + Math.sin(this.time * 3.2) * 0.15;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(visBoost, visBoost);

    // Subtle soft ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gentle arcane shimmer halo
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255, 224, 120, ${shimmer})`;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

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

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(-3.5, -2, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c084fc';
    ctx.beginPath(); ctx.arc(4, 2.5, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath(); ctx.arc(-2, 6, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  _renderPlazaWorld(ctx, sim, isOverview) {
    const strip = PLAZA_STRIP_RECT;
    const core = PLAZA_CORE_RECT;
    const westW = core.x - strip.x;                       // 924
    const eastX = core.x + core.w;                        // 2268
    const eastW = (strip.x + strip.w) - eastX;            // 924

    // 1. Hand-Painted West & East Ancient Ruin Wings (NO MORE EMPTY BOXES!)
    ctx.save();
    const westImg = assets.getBg('plaza_west');
    if (westImg) {
      ctx.drawImage(westImg, strip.x, strip.y, westW, strip.h);
    } else {
      ctx.fillStyle = '#141c27';
      ctx.fillRect(strip.x, strip.y, westW, strip.h);
    }

    const eastImg = assets.getBg('plaza_east');
    if (eastImg) {
      ctx.drawImage(eastImg, eastX, strip.y, eastW, strip.h);
    } else {
      ctx.fillStyle = '#141c27';
      ctx.fillRect(eastX, strip.y, eastW, strip.h);
    }

    // 2. Core Painted Central Plaza (assets/bg/bg_plaza.jpg)
    const bgImg = assets.getBg('plaza');
    if (bgImg) {
      ctx.drawImage(bgImg, core.x, core.y, core.w, core.h);
    } else {
      ctx.fillStyle = '#18222e';
      ctx.fillRect(core.x, core.y, core.w, core.h);
    }

    // Soft feathered stone-arch shadow across the two wing-to-plaza seams so all 3 artworks merge organically
    for (const seamX of [core.x, eastX]) {
      const seamGrad = ctx.createLinearGradient(seamX - 38, strip.y, seamX + 38, strip.y);
      seamGrad.addColorStop(0, 'rgba(8, 12, 18, 0)');
      seamGrad.addColorStop(0.5, 'rgba(8, 12, 18, 0.58)');
      seamGrad.addColorStop(1, 'rgba(8, 12, 18, 0)');
      ctx.fillStyle = seamGrad;
      ctx.fillRect(seamX - 38, strip.y, 76, strip.h);

      // Subtle gilded carved stone threshold line
      ctx.strokeStyle = 'rgba(214, 174, 92, 0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(seamX, strip.y + 18);
      ctx.lineTo(seamX, strip.y + strip.h - 18);
      ctx.stroke();
    }

    // Subtle living magical glows over West Wing Sapphire Fountain & East Wing Golden Crystal Shrine!
    const pulse = 0.55 + Math.sin(this.time * 2.6) * 0.2;
    ctx.globalCompositeOperation = 'lighter';
    const fX = strip.x + westW * 0.39;
    const fY = strip.y + strip.h * 0.44;
    const fg = ctx.createRadialGradient(fX, fY, 8, fX, fY, 130);
    fg.addColorStop(0, `rgba(96, 218, 255, ${0.28 * pulse})`);
    fg.addColorStop(1, 'rgba(96, 218, 255, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fX, fY, 130, 0, Math.PI * 2);
    ctx.fill();

    const sX = eastX + eastW * 0.79;
    const sY = strip.y + strip.h * 0.23;
    const sg = ctx.createRadialGradient(sX, sY, 8, sX, sY, 115);
    sg.addColorStop(0, `rgba(255, 198, 72, ${0.34 * pulse})`);
    sg.addColorStop(1, 'rgba(255, 198, 72, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sX, sY, 115, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    // Outer continuous burnished-gold border framing the entire 3128x680 Relic Boulevard
    ctx.strokeStyle = 'rgba(214, 174, 92, 0.52)';
    ctx.lineWidth = isOverview ? 6 : 3;
    ctx.strokeRect(strip.x, strip.y, strip.w, strip.h);
    ctx.restore();

    // 3. CENTRAL HEXAGRAM BOSS SUMMONING SOURCE (Wave 10+ invades EVERY alive player's arena!)
    const hx = PLAZA_HEX_WORLD.x;
    const hy = PLAZA_HEX_WORLD.y;
    drawGroundDecals(ctx, sim.plazaEffects.vfx, this.time);

    if (sim.wave < sim.bossUnlockWave || !sim.plazaBoss) {
      const leftWaves = Math.max(1, sim.bossUnlockWave - sim.wave);
      ctx.save();
      const pulse = 0.55 + Math.sin(this.time * 3) * 0.2;
      ctx.strokeStyle = `rgba(114, 239, 221, ${pulse * 0.55})`;
      ctx.lineWidth = isOverview ? 5 : 2.2;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(hx, hy, 128, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const txt = isOverview
        ? `⚡ 魔窟封印 · 第${sim.bossUnlockWave}波降临全图`
        : `⚡ 魔窟封印 · 第 ${sim.bossUnlockWave} 波起每波派霸主杀入全图战场（还剩 ${leftWaves} 波）`;
      ctx.font = isOverview ? '900 28px "Microsoft YaHei", sans-serif' : '800 12px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(txt).width + (isOverview ? 30 : 20);
      const th = isOverview ? 48 : 26;
      ctx.fillStyle = 'rgba(10, 16, 26, 0.88)';
      ctx.fillRect(hx - tw * 0.5, hy - th * 0.5, tw, th);
      ctx.strokeStyle = 'rgba(114, 239, 221, 0.72)';
      ctx.lineWidth = isOverview ? 3 : 1.4;
      ctx.strokeRect(hx - tw * 0.5, hy - th * 0.5, tw, th);
      ctx.fillStyle = '#a5f3fc';
      ctx.textAlign = 'center';
      ctx.fillText(txt, hx, hy + (isOverview ? 10 : 4));
      ctx.restore();
    } else {
      const boss = sim.plazaBoss;
      ctx.save();
      const pulse = 1 + Math.sin(this.time * 4.5) * 0.05;
      ctx.strokeStyle = 'rgba(255, 65, 95, 0.78)';
      ctx.lineWidth = isOverview ? 6 : 3;
      ctx.setLineDash([12, 6]);
      ctx.beginPath();
      ctx.arc(hx, hy, 134 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Animated preview of this wave's invading World Boss standing inside the Hexagram Circle
      this._drawMonsterSprite(ctx, {
        typeId: boss.typeId,
        x: hx,
        y: hy - 12,
        hp: boss.maxHp,
        maxHp: boss.maxHp,
        animSeed: boss.animSeed,
        hitFlash: 0,
        isPlazaBoss: true,
        title: boss.title,
        skipLabel: true,
      }, 'enemy', false, false, false, false, 1.42, isOverview);

      const statusLine = sim.phase === 'battle'
        ? `🔥 已降临全部玩家战场 · 突防-${boss.leakLives}命 · 击杀+${boss.goldReward}G`
        : `☠ 第${sim.wave}波首领·${boss.title} (HP ${boss.maxHp.toLocaleString()}) · 开波杀入全体赛道!`;
      ctx.save();
      ctx.font = isOverview ? '900 24px "Microsoft YaHei", sans-serif' : '800 11.5px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(statusLine).width + (isOverview ? 26 : 18);
      const th = isOverview ? 42 : 24;
      ctx.fillStyle = 'rgba(66, 10, 22, 0.92)';
      ctx.fillRect(hx - tw * 0.5, hy + 86, tw, th);
      ctx.strokeStyle = '#ff6b81';
      ctx.lineWidth = isOverview ? 3 : 1.5;
      ctx.strokeRect(hx - tw * 0.5, hy + 86, tw, th);
      ctx.fillStyle = '#ffe5ec';
      ctx.textAlign = 'center';
      ctx.fillText(statusLine, hx, hy + 86 + (isOverview ? 29 : 16));
      ctx.restore();
    }

    // 4. 7 STONE PEDESTALS (Each wave 4 random pedestals awaken from the 8 curated MEGA aces; 3 rest dormant!)
    if (sim.config.megaAltar && sim.megaOffers.length === 7) {
      for (let i = 0; i < 7; i++) {
        const offer = sim.megaOffers[i];
        const ped = PLAZA_PEDESTALS_WORLD[i];

        if (!offer) {
          // Dormant stone pedestal — faint ancient engraved ring, zero clutter
          if (!isOverview) {
            ctx.save();
            ctx.strokeStyle = 'rgba(182, 152, 98, 0.24)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.ellipse(ped.x, ped.y + 1, 22, 11, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          continue;
        }

        const megaDef = UNITS[offer.megaId];
        if (!megaDef) continue;
        const matched = Boolean(sim.findMaxedMatchForAltar(sim.human, offer.needId));

        // Illuminated golden rune ring sitting dead-center on the painted stone top
        ctx.save();
        ctx.strokeStyle = matched ? '#ffe066' : 'rgba(232, 186, 86, 0.72)';
        ctx.lineWidth = isOverview ? 5 : (matched ? 2.6 : 1.6);
        ctx.beginPath();
        ctx.ellipse(ped.x, ped.y + 1, matched ? 32 : 25, matched ? 16 : 12.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Spirit stands squarely ON TOP of the stone plinth (feet/shadow centered at ped.x, ped.y)
        this._drawMonsterSprite(ctx, {
          typeId: offer.megaId,
          x: ped.x,
          y: ped.y - 14,
          hp: megaDef.hp,
          maxHp: megaDef.hp,
          animSeed: i * 1.4,
          hitFlash: 0,
          skipLabel: true,
        }, 'wild', matched, false, false, false, 0.76, isOverview);

        // Compact single-line forged-gold pedestal tag pinned on the stone front face (zero overlap with neighbors!)
        if (!isOverview) {
          const pillTxt = matched ? '★ 点击超进!' : `✦ ${offer.needName}`;
          ctx.save();
          ctx.font = '800 9px "PingFang SC", "Microsoft YaHei", sans-serif';
          const tw = ctx.measureText(pillTxt).width + 10;
          const ph = 14;
          const px = ped.x - tw * 0.5;
          const py = ped.y + 12;
          ctx.fillStyle = matched ? 'rgba(72, 42, 8, 0.94)' : 'rgba(13, 12, 16, 0.88)';
          ctx.fillRect(px, py, tw, ph);
          ctx.strokeStyle = matched ? '#ffe066' : 'rgba(214, 174, 92, 0.58)';
          ctx.lineWidth = matched ? 1.4 : 0.9;
          ctx.strokeRect(px, py, tw, ph);
          ctx.textAlign = 'center';
          ctx.fillStyle = matched ? '#fff3bf' : '#eed8a1';
          ctx.fillText(pillTxt, ped.x, py + 10.2);
          ctx.restore();
        }
      }
    }

    if (isOverview) {
      ctx.save();
      ctx.font = '900 28px "Songti SC", "Microsoft YaHei", serif';
      ctx.textAlign = 'center';
      const landmarks = [
        { x: strip.x + westW * 0.5, y: strip.y + strip.h - 42, txt: '星辉秘泉 · 遗迹西翼', col: '#93e5ff', border: 'rgba(114, 224, 255, 0.55)' },
        { x: core.x + 975,          y: core.y + 84,          txt: '★ 7座超进神坛 · 本局8核轮换', col: '#ffe58f', border: 'rgba(255, 224, 102, 0.72)' },
        { x: eastX + eastW * 0.5,   y: strip.y + strip.h - 42, txt: '黄金晶殿 · 遗迹东翼', col: '#ffd98a', border: 'rgba(244, 196, 78, 0.55)' },
      ];
      for (const lm of landmarks) {
        const tw = ctx.measureText(lm.txt).width + 32;
        const th = 44;
        ctx.fillStyle = 'rgba(10, 14, 22, 0.82)';
        ctx.fillRect(lm.x - tw * 0.5, lm.y - th * 0.68, tw, th);
        ctx.strokeStyle = lm.border;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(lm.x - tw * 0.5, lm.y - th * 0.68, tw, th);
        ctx.fillStyle = lm.col;
        ctx.fillText(lm.txt, lm.x, lm.y);
      }
      ctx.restore();
    }

    // 5. Plaza VFX & floating text (world coordinates!)
    this._drawVfx(ctx, sim.plazaEffects);
  }

  _renderMinimap(sim) {
    const ctx = this.mmCtx;
    const W = this.mmCanvas.width;
    const H = this.mmCanvas.height;

    ctx.fillStyle = '#090f17';
    ctx.fillRect(0, 0, W, H);

    const sx = W / WORLD_W;
    const sy = H / WORLD_H;

    // Central Plaza strip
    const ps = PLAZA_STRIP_RECT;
    ctx.fillStyle = '#192330';
    ctx.fillRect(ps.x * sx, ps.y * sy, ps.w * sx, ps.h * sy);

    // Core Hexagram circle
    ctx.fillStyle = sim.wave >= sim.bossUnlockWave ? '#7a1930' : '#234a3a';
    ctx.beginPath();
    ctx.arc(PLAZA_HEX_WORLD.x * sx, PLAZA_HEX_WORLD.y * sy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sim.wave >= sim.bossUnlockWave ? '#ff99ac' : 'rgba(130, 220, 175, 0.85)';
    ctx.font = '800 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(sim.wave >= sim.bossUnlockWave ? 'BOSS' : '法阵', PLAZA_HEX_WORLD.x * sx, PLAZA_HEX_WORLD.y * sy + 2.5);

    // 7-Pedestal MEGA Altar badge
    const altarX = (PLAZA_CORE_RECT.x + 920) * sx;
    const altarY = (PLAZA_CORE_RECT.y + 80) * sy;
    ctx.fillStyle = '#3b1c5a';
    ctx.fillRect(altarX, altarY, 17, 28);
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = 1;
    ctx.strokeRect(altarX, altarY, 17, 28);
    ctx.fillStyle = '#ffe066';
    ctx.font = '800 7px sans-serif';
    ctx.fillText('超进', altarX + 8.5, altarY + 17);

    // 10 Distinct-Biome Player Arenas (NO egg spoiler dot — player must scan manually!)
    for (let i = 0; i < 10; i++) {
      const r = LANE_RECTS[i];
      const p = sim.players[i];
      const biome = PLAYER_BIOMES[i];
      const lx = r.x * sx;
      const ly = r.y * sy;
      const lw = r.w * sx;
      const lh = r.h * sy;

      ctx.fillStyle = p.dead ? '#1a1e24' : biome.floorTint;
      ctx.fillRect(lx, ly, lw, lh);
      ctx.strokeStyle = p.isHuman ? '#ffe066' : PLAYER_COLORS[i];
      ctx.lineWidth = p.isHuman ? 1.5 : 1;
      ctx.strokeRect(lx, ly, lw, lh);

      if (!p.dead) {
        ctx.fillStyle = PLAYER_COLORS[i];
        const allyUnits = sim.phase === 'battle' ? p.clones : p.owned;
        for (let k = 0; k < Math.min(18, allyUnits.length); k++) {
          const u = allyUnits[k];
          ctx.fillRect((r.x + u.x) * sx, (r.y + u.y) * sy, 1.8, 1.8);
        }
        ctx.fillStyle = '#ff4d4d';
        for (let k = 0; k < Math.min(18, p.enemies.length); k++) {
          const u = p.enemies[k];
          const sz = u.isPlazaBoss ? 3.2 : 1.8;
          ctx.fillRect((r.x + u.x) * sx - sz * 0.5, (r.y + u.y) * sy - sz * 0.5, sz, sz);
        }
      }
    }

    // LIVE WHITE RTS VIEWPORT CAMERA FRAME showing exact visible rectangle on the full map!
    const vis = this.getVisibleWorldBounds();
    const vx = Math.max(1, vis.left * sx);
    const vy = Math.max(1, vis.top * sy);
    const vw = Math.min(W - vx - 1, (vis.right - vis.left) * sx);
    const vh = Math.min(H - vy - 1, (vis.bottom - vis.top) * sy);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(vx, vy, Math.max(8, vw), Math.max(8, vh));
  }

  minimapClickToWorld(mx, my) {
    const W = this.mmCanvas.width;
    const H = this.mmCanvas.height;
    return {
      x: (mx / W) * WORLD_W,
      y: (my / H) * WORLD_H,
    };
  }
}
