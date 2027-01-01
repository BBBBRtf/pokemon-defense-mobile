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
      if (this.viewW < 680) {
        return { top: 44, bottom: 72, left: 0, right: 0 };
      }
      return { top: 56, bottom: 84, left: 10, right: 10 };
    }
    if (this.viewH <= 540) {
      // Phone Landscape: slim top pill (~35px) + right floating capsule (~58px), open bottom
      return { top: 38, bottom: 8, left: 10, right: 58 };
    }
    // iPad Landscape / Desktop: slim top pill (~50px) + floating centered bottom capsule (~82px)
    return { top: 50, bottom: 82, left: 14, right: 14 };
  }

  _measureCached(ctx, font, text) {
    if (!this._textWidthCache) this._textWidthCache = new Map();
    const key = `${font}|${text}`;
    let w = this._textWidthCache.get(key);
    if (w === undefined) {
      ctx.font = font;
      w = ctx.measureText(text).width;
      if (this._textWidthCache.size > 400) this._textWidthCache.clear();
      this._textWidthCache.set(key, w);
    }
    return w;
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
    const isCoarseMobile = rw < 960 || (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches);
    this.dpr = Math.min(window.devicePixelRatio || 1, isCoarseMobile ? 1.65 : 2);
    this.canvas.width = Math.max(1, Math.floor(rw * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(rh * this.dpr));
    this.isPortrait = rw / rh < 1.05;

    const ins = this._getHudInsets();
    const usableW = Math.max(160, rw - ins.left - ins.right);
    const usableH = Math.max(120, rh - ins.top - ins.bottom);

    // Reference scales inside the clear playable HUD safe band:
    // On Portrait Phone, frame the active inner courtyard (492x650) edge-to-edge so sprites are ~26% larger and never cramped!
    this.fullWorldScale = Math.min((usableW - 12) / WORLD_W, (usableH - 12) / WORLD_H);
    if (this.isPortrait && rw < 640) {
      this.laneFitScale = Math.min(usableW / 492, usableH / 650);
    } else {
      this.laneFitScale = Math.min(usableW / (LANE_W + 14), usableH / (LANE_H + 10));
    }
    // Fits Hexagram + ALL 7 MEGA Pedestals (x = PLAZA_CORE_RECT.x + 255 .. + 1235 -> ~990px wide, 680px tall)
    this.plazaFitScale = Math.min(usableW / 1015, usableH / 695);

    this.minScale = this.fullWorldScale * 0.94;
    this.maxScale = Math.max(this.laneFitScale * 2.6, 1.65);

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
    const isTight = this.camScale > this.fullWorldScale * 1.18;

    let minX = halfVisW - (ins.left + (isTight ? 0 : 8)) / this.camScale;
    let maxX = WORLD_W - halfVisW + (ins.right + (isTight ? 0 : 8)) / this.camScale;
    if (isTight && !this.isPortrait) {
      // Flush outer bastion alignment in landscape (zero dead empty strip to left of P1 or right of P5!)
      minX = halfVisW + 18 - ins.left / this.camScale;
      maxX = WORLD_W - halfVisW - 18 + ins.right / this.camScale;
    } else if (this.isPortrait) {
      // Symmetrical courtyard centering on P1/P5/P6/P10 in Portrait over seamless sanctuary stonework
      minX = Math.min(minX, LANE_RECTS[0].cx + hudShiftX);
      maxX = Math.max(maxX, LANE_RECTS[4].cx + hudShiftX);
    }
    if (minX >= maxX) {
      this.camX = WORLD_W * 0.5 + hudShiftX;
    } else {
      this.camX = Math.max(minX, Math.min(maxX, this.camX));
    }

    if (halfVisH * 2 >= WORLD_H + 80) {
      this.camY = WORLD_H * 0.5 + hudShiftY;
    } else if (isTight && !this.isPortrait) {
      const minY = halfVisH + 16 - ins.top / this.camScale;
      const maxY = WORLD_H - halfVisH - 16 + ins.bottom / this.camScale;
      this.camY = minY >= maxY ? WORLD_H * 0.5 + hudShiftY : Math.max(minY, Math.min(maxY, this.camY));
    } else {
      const minY = Math.min(LANE_RECTS[0].cy + hudShiftY - 30, halfVisH - 28);
      const maxY = Math.max(LANE_RECTS[5].cy + hudShiftY + 30, WORLD_H - halfVisH + 28);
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

    // Warm dark mossy-slate fallback (never harsh #070b11 pitch-black void!)
    ctx.fillStyle = '#141c24';
    ctx.fillRect(0, 0, cw, ch);

    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    ctx.translate(this.offsetX + sx, this.offsetY + sy);
    ctx.scale(this.camScale, this.camScale);

    const vis = this.getVisibleWorldBounds();
    const isOverview = this.camScale < this.laneFitScale * 0.48;

    // 1. Infinite Seamless Carved Sanctuary Stonework + 3D Citadel Ramparts & Grand Stairways
    this._drawWorldContinentBase(ctx, sim, vis, isOverview);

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

    // Only draw minimap when #minimap-panel is actually visible, throttled to ~8.3 FPS!
    this._mmAccum = (this._mmAccum || 0) + dt;
    if (this._mmAccum >= 0.12) {
      this._mmAccum = 0;
      if (this.mmCanvas && this.mmCanvas.offsetParent !== null) {
        this._renderMinimap(sim);
      }
    }
  }

  _ensureSanctuaryPattern(ctx) {
    if (this._stonePattern) return this._stonePattern;
    const S = 256;
    const off = document.createElement('canvas');
    off.width = S;
    off.height = S;
    const g = off.getContext('2d');

    // Deep mossy wet-mortar base matching bg_plaza.jpg & biome outer masonry
    g.fillStyle = '#0f161c';
    g.fillRect(0, 0, S, S);

    // Tileable 4-row running-bond weathered slate flagstones (zero visible grid seams!)
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const rowH = 64;
    const colsPerRow = [4, 4, 4, 4];
    for (let row = 0; row < 4; row++) {
      const y = row * rowH;
      const offsetX = (row % 2) * 32;
      const n = colsPerRow[row];
      const cellW = S / n;
      for (let col = -1; col <= n; col++) {
        const x = col * cellW + offsetX;
        const shade = 24 + Math.floor(nextRand() * 16);
        const blue = shade + 10 + Math.floor(nextRand() * 6);
        const green = shade + 7 + Math.floor(nextRand() * 6);
        const pad = 3;
        const bx = x + pad;
        const by = y + pad;
        const bw = cellW - pad * 2;
        const bh = rowH - pad * 2;

        // Subtle stone bevel fill
        const sg = g.createLinearGradient(bx, by, bx, by + bh);
        sg.addColorStop(0, `rgb(${shade + 8}, ${green + 8}, ${blue + 9})`);
        sg.addColorStop(0.55, `rgb(${shade}, ${green}, ${blue})`);
        sg.addColorStop(1, `rgb(${Math.max(12, shade - 7)}, ${Math.max(14, green - 6)}, ${Math.max(18, blue - 6)})`);
        g.fillStyle = sg;
        g.beginPath();
        if (g.roundRect) g.roundRect(bx, by, bw, bh, 4);
        else g.rect(bx, by, bw, bh);
        g.fill();

        // Top & left weathered catchlight lip
        g.strokeStyle = 'rgba(130, 152, 174, 0.14)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(bx + 4, by + 1);
        g.lineTo(bx + bw - 4, by + 1);
        g.stroke();

        // Occasional subtle emerald moss speck inside mortar corners
        if (nextRand() > 0.52) {
          g.fillStyle = `rgba(42, 74, 46, ${0.22 + nextRand() * 0.24})`;
          g.beginPath();
          g.ellipse(bx + nextRand() * bw, by + (nextRand() < 0.5 ? 2 : bh - 2), 6 + nextRand() * 9, 2.5 + nextRand() * 2.5, 0, 0, Math.PI * 2);
          g.fill();
        }
        // Subtle fine stone crack / speck
        if (nextRand() > 0.45) {
          g.strokeStyle = 'rgba(8, 12, 16, 0.32)';
          g.lineWidth = 1;
          const cx = bx + 10 + nextRand() * (bw - 20);
          const cy = by + 10 + nextRand() * (bh - 20);
          g.beginPath();
          g.moveTo(cx, cy);
          g.lineTo(cx + (nextRand() - 0.5) * 18, cy + (nextRand() - 0.5) * 12);
          g.stroke();
        }
      }
    }

    // Subtle carved bronze inlay dot at center of pattern
    g.fillStyle = 'rgba(182, 146, 78, 0.08)';
    g.fillRect(0, 0, S, 1);
    g.fillRect(0, 128, S, 1);

    this._stonePattern = ctx.createPattern(off, 'repeat');
    return this._stonePattern;
  }

  _drawPlaque(ctx, x, y, w, h, r, bgTop, bgBot, borderCol, lineW = 1.2) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    if (bgBot && bgBot !== bgTop) {
      const gr = ctx.createLinearGradient(x, y, x, y + h);
      gr.addColorStop(0, bgTop);
      gr.addColorStop(1, bgBot);
      ctx.fillStyle = gr;
    } else {
      ctx.fillStyle = bgTop;
    }
    ctx.fill();
    if (borderCol && lineW > 0) {
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = lineW;
      ctx.stroke();
    }
  }

  _drawBeveledStoneFrame(ctx, x, y, w, h, outerCol, midCol, innerCol, isOverview, hasRivets = true) {
    // Deep carved outer recess separating stone wall from painted floor
    ctx.strokeStyle = outerCol;
    ctx.lineWidth = isOverview ? 12 : 7;
    ctx.strokeRect(x, y, w, h);
    // Main burnished antique-bronze / player-gold molding
    ctx.strokeStyle = midCol;
    ctx.lineWidth = isOverview ? 6 : 3.2;
    ctx.strokeRect(x, y, w, h);
    // Crisp top/inner catchlight bevel
    ctx.strokeStyle = innerCol;
    ctx.lineWidth = isOverview ? 2 : 1.1;
    ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

    if (hasRivets && !isOverview) {
      const corners = [[x + 2, y + 2], [x + w - 2, y + 2], [x + 2, y + h - 2], [x + w - 2, y + h - 2]];
      ctx.fillStyle = midCol;
      for (const [cx, cy] of corners) {
        ctx.fillRect(cx - 5, cy - 5, 10, 10);
        ctx.fillStyle = '#fff0b8';
        ctx.fillRect(cx - 2, cy - 2, 4, 4);
        ctx.fillStyle = midCol;
      }
    }
  }

  _drawBrazier(ctx, x, y, radius, isOverview) {
    const flicker = 0.85 + Math.sin(this.time * 7.4 + x * 0.11 + y * 0.07) * 0.15;
    if (!isOverview) {
      ctx.fillStyle = `rgba(255, 148, 42, ${0.19 * flicker})`;
      ctx.beginPath();
      ctx.arc(x, y, radius * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2a221c';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c89a48';
    ctx.lineWidth = isOverview ? 2 : 1.4;
    ctx.stroke();

    ctx.fillStyle = '#ff6b1a';
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.62 * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe994';
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.34 * flicker, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawWorldContinentBase(ctx, sim, vis, isOverview) {
    // 1. Tile infinite seamless carved slate temple stonework across the entire visible frustum (ZERO black void anywhere!)
    const pat = this._ensureSanctuaryPattern(ctx);
    const pad = 96;
    const vx = Math.floor(vis.left - pad);
    const vy = Math.floor(vis.top - pad);
    const vw = Math.ceil(vis.right - vis.left + pad * 2);
    const vh = Math.ceil(vis.bottom - vis.top + pad * 2);
    ctx.fillStyle = pat || '#18212b';
    ctx.fillRect(vx, vy, vw, vh);

    // Subtle warm sanctuary ambience bathing the central citadel
    const amb = ctx.createRadialGradient(WORLD_W * 0.5, WORLD_H * 0.5, 220, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W * 0.68);
    amb.addColorStop(0, 'rgba(66, 92, 114, 0.14)');
    amb.addColorStop(0.65, 'rgba(18, 28, 38, 0.10)');
    amb.addColorStop(1, 'rgba(6, 10, 14, 0.42)');
    ctx.fillStyle = amb;
    ctx.fillRect(vx, vy, vw, vh);

    // 2. Raised Citadel Sanctuary Outer Terrace (replaces floating black frame boxes!)
    const bx = 24;
    const by = 24;
    const bw = WORLD_W - 48;
    const bh = WORLD_H - 48;
    ctx.fillStyle = 'rgba(26, 35, 46, 0.42)';
    ctx.fillRect(bx, by, bw, bh);
    this._drawBeveledStoneFrame(ctx, bx, by, bw, bh, 'rgba(12, 16, 22, 0.85)', 'rgba(196, 152, 74, 0.56)', 'rgba(255, 232, 168, 0.22)', isOverview, true);

    // 3. Sculpted 3D Vertical Dividing Stone Ramparts between columns 0..4 (eliminating all black gutters!)
    for (let row = 0; row < 2; row++) {
      const r0 = LANE_RECTS[row * 5];
      const ry = r0.y;
      const rh = r0.h;
      for (let col = 0; col < 4; col++) {
        const leftLane = LANE_RECTS[row * 5 + col];
        const gx = leftLane.x + leftLane.w; // 32px gap width
        const gw = 32;
        if (vis.right < gx - 40 || vis.left > gx + gw + 40 || vis.bottom < ry - 20 || vis.top > ry + rh + 20) continue;

        const wg = ctx.createLinearGradient(gx, ry, gx + gw, ry);
        wg.addColorStop(0, '#10151b');
        wg.addColorStop(0.18, '#2b3440');
        wg.addColorStop(0.5, '#35404d');
        wg.addColorStop(0.82, '#252e39');
        wg.addColorStop(1, '#10151b');
        ctx.fillStyle = wg;
        ctx.fillRect(gx, ry, gw, rh);

        // Recessed stone parapet coping & antique-bronze rune seam
        ctx.fillStyle = 'rgba(210, 168, 90, 0.28)';
        ctx.fillRect(gx + 15, ry + 18, 2, rh - 36);

        if (!isOverview) {
          ctx.fillStyle = 'rgba(10, 14, 19, 0.5)';
          for (let sy = ry + 64; sy < ry + rh; sy += 72) {
            ctx.fillRect(gx + 2, sy, gw - 4, 2);
          }
        }
        // Flickering fire braziers flanking top, middle & bottom of every rampart
        this._drawBrazier(ctx, gx + gw * 0.5, ry + 26, isOverview ? 11 : 7.5, isOverview);
        this._drawBrazier(ctx, gx + gw * 0.5, ry + rh * 0.42, isOverview ? 11 : 7.5, isOverview);
        this._drawBrazier(ctx, gx + gw * 0.5, ry + rh - 26, isOverview ? 11 : 7.5, isOverview);
      }
    }

    // 4. Horizontal Stone Balustrade Parapets separating Arena Rows from Central Plaza (with 10 wide Grand Stairways!)
    const hasBoss = Boolean(sim.plazaBoss && sim.wave >= sim.bossUnlockWave);
    const bandYList = [
      { y: LANE_RECTS[0].y + LANE_RECTS[0].h, h: PLAZA_STRIP_RECT.y - (LANE_RECTS[0].y + LANE_RECTS[0].h), dir: 'down' },
      { y: PLAZA_STRIP_RECT.y + PLAZA_STRIP_RECT.h, h: LANE_RECTS[5].y - (PLAZA_STRIP_RECT.y + PLAZA_STRIP_RECT.h), dir: 'up' },
    ];
    for (const band of bandYList) {
      if (vis.bottom < band.y - 30 || vis.top > band.y + band.h + 30) continue;
      const hg = ctx.createLinearGradient(0, band.y, 0, band.y + band.h);
      hg.addColorStop(0, '#141a21');
      hg.addColorStop(0.28, '#2d3744');
      hg.addColorStop(0.72, '#222b35');
      hg.addColorStop(1, '#12181f');
      ctx.fillStyle = hg;
      ctx.fillRect(PLAZA_STRIP_RECT.x, band.y, PLAZA_STRIP_RECT.w, band.h);

      // Subtle stone balustrade edge lines
      ctx.strokeStyle = 'rgba(204, 162, 86, 0.36)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(PLAZA_STRIP_RECT.x, band.y + 4);
      ctx.lineTo(PLAZA_STRIP_RECT.x + PLAZA_STRIP_RECT.w, band.y + 4);
      ctx.moveTo(PLAZA_STRIP_RECT.x, band.y + band.h - 4);
      ctx.lineTo(PLAZA_STRIP_RECT.x + PLAZA_STRIP_RECT.w, band.y + band.h - 4);
      ctx.stroke();
    }

    // 5. Wide 216px Grand Carved-Stone Stairways linking every single Arena seamlessly into the Central Relic Plaza
    for (let i = 0; i < 10; i++) {
      const r = LANE_RECTS[i];
      const bxC = r.cx;
      const by1 = r.row === 0 ? r.y + r.h : PLAZA_STRIP_RECT.y + PLAZA_STRIP_RECT.h;
      const by2 = r.row === 0 ? PLAZA_STRIP_RECT.y : r.y;
      const topY = Math.min(by1, by2);
      const h = Math.abs(by2 - by1);
      const stairW = 216;
      const sx = bxC - stairW * 0.5;
      if (vis.right < sx - 40 || vis.left > sx + stairW + 40 || vis.bottom < topY - 30 || vis.top > topY + h + 30) continue;

      // Stone landing slab
      ctx.fillStyle = '#28313d';
      ctx.fillRect(sx, topY, stairW, h);

      // 5 horizontal carved stone steps with light risers
      const steps = 5;
      const stepH = h / steps;
      for (let s = 0; s < steps; s++) {
        const sy = topY + s * stepH;
        ctx.fillStyle = s % 2 === 0 ? '#323e4d' : '#26303c';
        ctx.fillRect(sx + 6, sy, stairW - 12, stepH - 1);
        ctx.fillStyle = 'rgba(190, 208, 224, 0.14)';
        ctx.fillRect(sx + 6, sy, stairW - 12, 1.5);
        ctx.fillStyle = 'rgba(8, 12, 16, 0.45)';
        ctx.fillRect(sx + 6, sy + stepH - 1.5, stairW - 12, 1.5);
      }

      // Flanking bronze-trimmed stone balusters + glowing center rune conduit
      ctx.fillStyle = '#404c5a';
      ctx.fillRect(sx, topY, 10, h);
      ctx.fillRect(sx + stairW - 10, topY, 10, h);
      ctx.strokeStyle = 'rgba(214, 174, 92, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(sx, topY, stairW, h);

      // Glowing invasion conduit runner (calm gold normally, blazing crimson when Wave 10+ Boss awakens!)
      ctx.fillStyle = hasBoss ? 'rgba(255, 76, 102, 0.55)' : 'rgba(218, 174, 88, 0.34)';
      ctx.fillRect(bxC - 4, topY, 8, h);
      ctx.fillStyle = hasBoss ? '#ff99aa' : 'rgba(255, 232, 168, 0.45)';
      ctx.fillRect(bxC - 1, topY, 2, h);

      // Twin brazier bollards welcoming each player arena entrance
      this._drawBrazier(ctx, sx + 5, topY + h * 0.5, isOverview ? 9 : 6.5, isOverview);
      this._drawBrazier(ctx, sx + stairW - 5, topY + h * 0.5, isOverview ? 9 : 6.5, isOverview);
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

    // Sculpted Beveled Dark-Bronze & Royal-Gold Territory Frame (zero harsh neon lines!)
    const isHumanLane = player.isHuman;
    this._drawBeveledStoneFrame(
      ctx,
      0, 0, LANE_W, LANE_H,
      'rgba(10, 12, 16, 0.90)',
      isHumanLane ? '#f0c85c' : biome.accent,
      isHumanLane ? 'rgba(255, 244, 198, 0.65)' : 'rgba(240, 224, 184, 0.28)',
      isOverview,
      true
    );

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

    // Warm golden inner sanctuary glow on human player's arena (never black-dim neighbor arenas!)
    if (!isOverview && isHumanLane) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 224, 110, 0.36)';
      ctx.lineWidth = 5;
      ctx.strokeRect(5, 5, LANE_W - 10, LANE_H - 10);
      ctx.restore();
    }

    // Top Territory & Biome Crest Header (extra large & readable when zoomed out to Full Map!)
    this._drawArenaHeaderPlaque(ctx, player, biome, isOverview);

    if (player.dead) {
      ctx.fillStyle = 'rgba(10, 12, 16, 0.62)';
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
      // Big sculpted obsidian-gold scouting banner visible across the entire 10-player map
      const bh = 66;
      this._drawPlaque(
        ctx, 12, 10, LANE_W - 24, bh, 12,
        player.isHuman ? 'rgba(84, 52, 14, 0.94)' : 'rgba(18, 24, 34, 0.92)',
        player.isHuman ? 'rgba(42, 24, 6, 0.96)' : 'rgba(10, 14, 22, 0.95)',
        player.isHuman ? '#ffe066' : biome.accent,
        3.5
      );

      // Colored player seat crest gem
      ctx.fillStyle = PLAYER_COLORS[player.idx];
      ctx.beginPath();
      ctx.arc(38, 43, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = player.isHuman ? '#ffe066' : '#f1f5f9';
      ctx.font = '900 27px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`P${player.idx + 1} ${player.isHuman ? '★我方' : player.name} · ${biome.name}`, 58, 52);

      ctx.textAlign = 'right';
      ctx.fillStyle = player.dead ? '#ff6b6b' : '#7ef2a6';
      ctx.font = '900 25px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(player.dead ? '淘汰' : `♥${player.lives} ⚔${player.owned.length}`, LANE_W - 26, 52);
    } else {
      // Sleek beveled biome nameplate pinned right at top rim
      const title = `P${player.idx + 1} ${player.isHuman ? '我方' : player.name} · ${biome.name}  ♥${player.lives}`;
      const pFont = '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      const tw = this._measureCached(ctx, pFont, title) + 36;
      const px = LANE_W * 0.5 - tw * 0.5;
      this._drawPlaque(
        ctx, px, 10, tw, 23, 11.5,
        player.isHuman ? 'rgba(62, 36, 10, 0.92)' : 'rgba(18, 24, 34, 0.88)',
        player.isHuman ? 'rgba(32, 18, 5, 0.95)' : 'rgba(10, 14, 20, 0.92)',
        player.isHuman ? '#ffe066' : biome.accent,
        1.4
      );
      ctx.fillStyle = PLAYER_COLORS[player.idx];
      ctx.beginPath();
      ctx.arc(px + 13, 21.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.78)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      ctx.font = pFont;
      ctx.fillStyle = player.isHuman ? '#ffe594' : '#f1e7d0';
      ctx.textAlign = 'center';
      ctx.fillText(title, LANE_W * 0.5 + 7, 25.5);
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
    const wFont = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = this._measureCached(ctx, wFont, txt) + 18;
    this._drawPlaque(ctx, cx - tw * 0.5, y - 10, tw, 19, 9.5, 'rgba(54, 14, 18, 0.94)', 'rgba(26, 7, 9, 0.96)', inBattle ? '#ff6b6b' : 'rgba(216, 118, 98, 0.78)', 1.2);
    ctx.font = wFont;
    ctx.fillStyle = '#ffc9c9';
    ctx.textAlign = 'center';
    ctx.fillText(txt, cx, y + 3.2);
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
    const fFont = '800 9px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = this._measureCached(ctx, fFont, txt) + 12;
    this._drawPlaque(
      ctx, x - tw * 0.5, y - 25, tw, 14, 7,
      'rgba(22, 20, 28, 0.92)', 'rgba(11, 10, 14, 0.95)',
      elKey === 'random' ? 'rgba(218, 178, 96, 0.72)' : el.color,
      0.95
    );
    ctx.font = fFont;
    ctx.fillStyle = '#f8efd8';
    ctx.textAlign = 'center';
    ctx.fillText(txt, x, y - 14.8);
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
      ctx.globalAlpha = 0.24 + (def.passiveTier >= 2 ? 0.14 : 0) + (u.passiveFlash || 0) * 0.40;
      ctx.lineWidth = def.passiveTier >= 2 ? 2.0 : 1.4;
      ctx.beginPath();
      ctx.ellipse(x, y + half * 0.40, half * 0.74 * pulse, half * 0.34 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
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
      ctx.strokeStyle = isSelected ? 'rgba(255, 224, 110, 0.55)' : (u.isPlazaBoss ? 'rgba(255, 60, 95, 0.35)' : 'rgba(240, 171, 252, 0.35)');
      ctx.lineWidth = isSelected ? 6 : 5;
      ctx.beginPath();
      ctx.ellipse(x, y + half * 0.38, half * 0.64, half * 0.30, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = isSelected ? '#ffe580' : ringColor;
    ctx.lineWidth = isSelected ? 2.6 : (def.isMega || u.isPlazaBoss ? 2.6 : (def.legendary ? 2.1 : 1.5));
    ctx.beginPath();
    ctx.ellipse(x, y + half * 0.38, half * 0.58, half * 0.27, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3b. Back-layer orbiting MEGA/Boss crystals (skip on regular wilds to save GPU blend switches!)
    if (def.isMega || u.isPlazaBoss) {
      this._drawAmbientLifeParticles(ctx, x, y + totalLift, half, def, u, true, isWild);
    }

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

    // 4b. Front-layer ambient life motes ONLY on evolved/MEGA/Boss/selected units (zero blend-mode thrash on 18 idle wilds!)
    if (!isWild || isSelected || def.legendary) {
      this._drawAmbientLifeParticles(ctx, x, y + totalLift, half, def, u, false, isWild);
    }

    // Direct Visual Catch Prompt above Selected Wild Creature ("✦ 再点抓取 20G")!
    if (isWild && isSelected) {
      const cy = y - half * 0.96 - 17 + totalLift + Math.sin(this.time * 8) * 2.5;
      const promptTxt = `✦ 再点抓取 ${def.catchCost}G`;
      const pFont = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      const pw = this._measureCached(ctx, pFont, promptTxt) + 14;
      this._drawPlaque(ctx, x - pw * 0.5, cy - 10, pw, 18, 9, 'rgba(184, 114, 20, 0.96)', 'rgba(98, 56, 8, 0.98)', '#fff0a8', 1.4);
      ctx.font = pFont;
      ctx.fillStyle = '#fff9db';
      ctx.textAlign = 'center';
      ctx.fillText(promptTxt, x, cy + 2.5);
    } else if (side === 'ally' && canMega) {
      const cy = y - half * 0.96 - 16 + totalLift + Math.sin(this.time * 6 + u.animSeed) * 3;
      this._drawPlaque(ctx, x - 31, cy - 9, 62, 17, 8.5, 'rgba(84, 28, 118, 0.95)', 'rgba(42, 14, 62, 0.97)', '#ffe066', 1.5);
      ctx.fillStyle = '#ffe066';
      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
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
    if (!isWild || def.legendary) {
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

    // 6. Clutter-Free Minimal Rounded Badges (Cached text widths — zero measureText per-frame cost!)
    if (!u.skipLabel) {
      const ly = y + half * 0.52 + 8;
      const canFamilyMega = this._currentSim
        ? this._currentSim.isFamilyMegaEligible(def.family)
        : Boolean(def.familyMegaId);

      if (isWild && !u.isPlazaBoss) {
        const prefix = def.legendary ? '★' : (canFamilyMega ? '✦' : '');
        const pricePart = `${prefix}${def.catchCost}G`;
        const bFont = (def.legendary || canFamilyMega)
          ? '800 9px "PingFang SC", "Microsoft YaHei", sans-serif'
          : '700 8px "PingFang SC", "Microsoft YaHei", sans-serif';
        const tw = this._measureCached(ctx, bFont, pricePart) + 9;
        const pillH = 12.5;
        const rx = x - tw * 0.5;
        const ry = ly - pillH + 2.8;

        const bgTop = isSelected
          ? 'rgba(136, 84, 14, 0.96)'
          : (def.legendary ? 'rgba(64, 34, 12, 0.94)' : (canFamilyMega ? 'rgba(42, 30, 14, 0.92)' : 'rgba(18, 20, 26, 0.82)'));
        const borderC = isSelected
          ? '#fff0a3'
          : (def.legendary ? 'rgba(255, 220, 120, 0.92)' : (canFamilyMega ? 'rgba(234, 184, 78, 0.78)' : 'rgba(176, 158, 124, 0.34)'));
        this._drawPlaque(ctx, rx, ry, tw, pillH, 6, bgTop, null, borderC, (def.legendary || isSelected || canFamilyMega) ? 1.05 : 0.7);

        ctx.font = bFont;
        ctx.textAlign = 'center';
        ctx.fillStyle = isSelected ? '#fff9db' : (def.legendary ? '#ffe8a3' : (canFamilyMega ? '#ffd978' : '#e6c57a'));
        ctx.fillText(pricePart, x, ly);
      } else if (u.isPlazaBoss || def.isMega || (side === 'ally' && def.isMaxNormal)) {
        const badgeTxt = u.isPlazaBoss
          ? `☠ ${u.title || '魔窟霸主'}`
          : (def.isMega ? '★ MEGA' : (canFamilyMega ? '✦ Lv.100' : 'Lv.100'));
        const bFont = (u.isPlazaBoss || def.isMega)
          ? '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif'
          : '800 8.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        const tw = this._measureCached(ctx, bFont, badgeTxt) + 10;
        const pillH = 13;
        const rx = x - tw * 0.5;
        const ry = ly - pillH + 2.8;
        const bgTop = u.isPlazaBoss ? 'rgba(84, 14, 26, 0.95)' : (def.isMega ? 'rgba(72, 40, 10, 0.94)' : 'rgba(20, 20, 28, 0.88)');
        const borderC = u.isPlazaBoss ? '#ff6b81' : (def.isMega ? '#ffe066' : 'rgba(222, 180, 92, 0.72)');
        this._drawPlaque(ctx, rx, ry, tw, pillH, 6.5, bgTop, null, borderC, (u.isPlazaBoss || def.isMega) ? 1.2 : 0.85);
        ctx.font = bFont;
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

    // 1. Unified Seamless 3128x680 Central Relic Plaza Panorama (sliced from a single continuous artwork — ZERO seam bars!)
    ctx.save();
    const westImg = assets.getBg('plaza_west');
    if (westImg) {
      ctx.drawImage(westImg, strip.x, strip.y, westW + 0.8, strip.h);
    } else {
      ctx.fillStyle = '#18222e';
      ctx.fillRect(strip.x, strip.y, westW, strip.h);
    }

    const eastImg = assets.getBg('plaza_east');
    if (eastImg) {
      ctx.drawImage(eastImg, eastX - 0.8, strip.y, eastW + 0.8, strip.h);
    } else {
      ctx.fillStyle = '#18222e';
      ctx.fillRect(eastX, strip.y, eastW, strip.h);
    }

    const bgImg = assets.getBg('plaza');
    if (bgImg) {
      ctx.drawImage(bgImg, core.x, core.y, core.w, core.h);
    } else {
      ctx.fillStyle = '#18222e';
      ctx.fillRect(core.x, core.y, core.w, core.h);
    }

    // Subtle living magical glows over West Wing Sapphire Fountain & East Wing Golden Crystal Shrine!
    const pulse = 0.55 + Math.sin(this.time * 2.6) * 0.2;
    ctx.globalCompositeOperation = 'lighter';
    const fX = strip.x + westW * 0.34;
    const fY = strip.y + strip.h * 0.54;
    const fg = ctx.createRadialGradient(fX, fY, 8, fX, fY, 130);
    fg.addColorStop(0, `rgba(96, 218, 255, ${0.26 * pulse})`);
    fg.addColorStop(1, 'rgba(96, 218, 255, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fX, fY, 130, 0, Math.PI * 2);
    ctx.fill();

    const sX = eastX + eastW * 0.78;
    const sY = strip.y + strip.h * 0.25;
    const sg = ctx.createRadialGradient(sX, sY, 8, sX, sY, 120);
    sg.addColorStop(0, `rgba(255, 198, 72, ${0.32 * pulse})`);
    sg.addColorStop(1, 'rgba(255, 198, 72, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sX, sY, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    // Sculpted beveled antique-gold architectural border framing the entire unified Relic Boulevard
    this._drawBeveledStoneFrame(
      ctx,
      strip.x, strip.y, strip.w, strip.h,
      'rgba(10, 12, 16, 0.88)',
      'rgba(218, 174, 88, 0.72)',
      'rgba(255, 240, 190, 0.34)',
      isOverview,
      true
    );
    ctx.restore();

    // 3. CENTRAL HEXAGRAM BOSS SUMMONING SOURCE (Wave 10+ invades EVERY alive player's arena!)
    const hx = PLAZA_HEX_WORLD.x;
    const hy = PLAZA_HEX_WORLD.y;
    drawGroundDecals(ctx, sim.plazaEffects.vfx, this.time);

    if (sim.wave < sim.bossUnlockWave || !sim.plazaBoss) {
      const leftWaves = Math.max(1, sim.bossUnlockWave - sim.wave);
      ctx.save();
      const sealPulse = 0.55 + Math.sin(this.time * 3) * 0.2;
      ctx.strokeStyle = `rgba(114, 239, 221, ${sealPulse * 0.48})`;
      ctx.lineWidth = isOverview ? 4.5 : 2.0;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.arc(hx, hy, 126, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const txt = isOverview
        ? `⚡ 魔窟封印 · 第${sim.bossUnlockWave}波降临全图`
        : `⚡ 魔窟封印 · 第 ${sim.bossUnlockWave} 波起每波派霸主杀入全图（还剩 ${leftWaves} 波）`;
      const hFont = isOverview ? '900 28px "PingFang SC", "Microsoft YaHei", sans-serif' : '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      const tw = this._measureCached(ctx, hFont, txt) + (isOverview ? 36 : 24);
      const th = isOverview ? 48 : 27;
      // Sit neatly below the carved summoning circle so the beautiful glowing runes shine unobstructed!
      const tagY = isOverview ? hy - th * 0.5 : hy + 112;
      this._drawPlaque(ctx, hx - tw * 0.5, tagY, tw, th, th * 0.5, 'rgba(14, 24, 34, 0.90)', 'rgba(8, 13, 20, 0.94)', 'rgba(114, 239, 221, 0.72)', isOverview ? 3 : 1.4);
      ctx.font = hFont;
      ctx.fillStyle = '#baf6ff';
      ctx.textAlign = 'center';
      ctx.fillText(txt, hx, tagY + (isOverview ? 33 : 17.5));
      ctx.restore();
    } else {
      const boss = sim.plazaBoss;
      ctx.save();
      const bPulse = 1 + Math.sin(this.time * 4.5) * 0.05;
      ctx.strokeStyle = 'rgba(255, 65, 95, 0.78)';
      ctx.lineWidth = isOverview ? 6 : 3;
      ctx.setLineDash([12, 6]);
      ctx.beginPath();
      ctx.arc(hx, hy, 134 * bPulse, 0, Math.PI * 2);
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
      const sFont = isOverview ? '900 24px "PingFang SC", "Microsoft YaHei", sans-serif' : '800 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      const tw = this._measureCached(ctx, sFont, statusLine) + (isOverview ? 30 : 22);
      const th = isOverview ? 42 : 25;
      this._drawPlaque(ctx, hx - tw * 0.5, hy + 88, tw, th, th * 0.5, 'rgba(84, 14, 28, 0.94)', 'rgba(42, 7, 14, 0.96)', '#ff6b81', isOverview ? 3 : 1.5);
      ctx.font = sFont;
      ctx.fillStyle = '#ffe5ec';
      ctx.textAlign = 'center';
      ctx.fillText(statusLine, hx, hy + 88 + (isOverview ? 29 : 16.5));
      ctx.restore();
    }

    // 4. 7 STONE PEDESTALS (All 7 occupied by rotating picks from THIS match's 8 random MEGA cores!)
    if (sim.config.megaAltar && sim.megaOffers.length === 7) {
      for (let i = 0; i < 7; i++) {
        const offer = sim.megaOffers[i];
        const ped = PLAZA_PEDESTALS_WORLD[i];

        if (!offer) {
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

        ctx.save();
        ctx.strokeStyle = matched ? '#ffe066' : 'rgba(232, 186, 86, 0.72)';
        ctx.lineWidth = isOverview ? 5 : (matched ? 2.6 : 1.6);
        ctx.beginPath();
        ctx.ellipse(ped.x, ped.y + 1, matched ? 32 : 25, matched ? 16 : 12.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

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

        if (!isOverview) {
          const pillTxt = matched ? '★ 点击超进!' : `✦ ${offer.needName}`;
          ctx.save();
          const pFont = '800 9px "PingFang SC", "Microsoft YaHei", sans-serif';
          const tw = this._measureCached(ctx, pFont, pillTxt) + 12;
          const ph = 15;
          const px = ped.x - tw * 0.5;
          const py = ped.y + 12;
          this._drawPlaque(
            ctx, px, py, tw, ph, 7.5,
            matched ? 'rgba(136, 78, 14, 0.96)' : 'rgba(22, 20, 28, 0.90)',
            matched ? 'rgba(68, 36, 6, 0.98)' : 'rgba(10, 10, 14, 0.94)',
            matched ? '#ffe066' : 'rgba(218, 178, 96, 0.65)',
            matched ? 1.4 : 0.95
          );
          ctx.font = pFont;
          ctx.textAlign = 'center';
          ctx.fillStyle = matched ? '#fff3bf' : '#f2ddaa';
          ctx.fillText(pillTxt, ped.x, py + 10.6);
          ctx.restore();
        }
      }
    }

    if (isOverview) {
      ctx.save();
      const lFont = '900 28px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.font = lFont;
      ctx.textAlign = 'center';
      const landmarks = [
        { x: strip.x + westW * 0.42, y: strip.y + strip.h - 42, txt: '星辉秘泉 · 遗迹西翼', col: '#a8ecff', border: 'rgba(114, 224, 255, 0.62)' },
        { x: core.x + 975,           y: core.y + 84,            txt: '★ 7座超进神坛 · 本局8核轮换', col: '#ffe58f', border: 'rgba(255, 224, 102, 0.78)' },
        { x: eastX + eastW * 0.54,   y: strip.y + strip.h - 42, txt: '黄金晶殿 · 遗迹东翼', col: '#ffd98a', border: 'rgba(244, 196, 78, 0.62)' },
      ];
      for (const lm of landmarks) {
        const tw = this._measureCached(ctx, lFont, lm.txt) + 36;
        const th = 46;
        this._drawPlaque(ctx, lm.x - tw * 0.5, lm.y - th * 0.68, tw, th, th * 0.5, 'rgba(18, 22, 32, 0.88)', 'rgba(8, 12, 18, 0.92)', lm.border, 2.5);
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
