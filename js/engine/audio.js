// Procedural Web Audio Sound Engine (Zero external audio files, elemental combat + freeze shatter + tesla zaps!)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._lastHitAt = 0;
  }

  ensure() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, endFreq, dur, type = 'triangle', gainVal = 0.08, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  click() { this.tone(540, 680, 0.055, 'triangle', 0.05); }

  catchOk() {
    this.tone(420, 640, 0.09, 'triangle', 0.09, 0);
    this.tone(640, 960, 0.14, 'sine', 0.09, 0.08);
  }

  catchFail() {
    this.tone(240, 140, 0.16, 'sawtooth', 0.07, 0);
    this.tone(180, 110, 0.18, 'sawtooth', 0.06, 0.1);
  }

  evolve() {
    this.tone(360, 520, 0.1, 'triangle', 0.09, 0);
    this.tone(520, 740, 0.12, 'triangle', 0.09, 0.08);
    this.tone(740, 1080, 0.22, 'sine', 0.11, 0.16);
  }

  sell() {
    this.tone(760, 980, 0.08, 'sine', 0.07, 0);
    this.tone(980, 1280, 0.1, 'sine', 0.06, 0.06);
  }

  waveHorn() {
    this.tone(146, 146, 0.45, 'sawtooth', 0.07, 0);
    this.tone(220, 200, 0.55, 'sawtooth', 0.06, 0.1);
  }

  leak() {
    this.tone(190, 90, 0.25, 'sawtooth', 0.11, 0);
  }

  boom() {
    this.tone(130, 32, 0.34, 'sawtooth', 0.15, 0);
    this.tone(92, 26, 0.42, 'square', 0.1, 0.04);
  }

  // Distinct crystalline Ice Freeze Snap SFX!
  freezeSnap() {
    const now = performance.now();
    if (now - this._lastHitAt < 65) return;
    this._lastHitAt = now;
    this.tone(1520, 2400, 0.09, 'sine', 0.065, 0);
    this.tone(2100, 1150, 0.15, 'triangle', 0.055, 0.035);
  }

  // Rate-limited signature elemental SFX
  elementHit(school, isUlt = false) {
    const now = performance.now();
    const minGap = isUlt ? 45 : 105;
    if (now - this._lastHitAt < minGap) return;
    this._lastHitAt = now;
    const v = isUlt ? 1.55 : 1.0;

    if (school === 'ice') {
      this.tone(1350, 2150, isUlt ? 0.18 : 0.09, 'sine', 0.05 * v, 0);
      this.tone(1850, 920, isUlt ? 0.22 : 0.1, 'triangle', 0.04 * v, 0.03);
    } else if (school === 'fire' || school === 'dragon') {
      this.tone(230, 68, isUlt ? 0.28 : 0.13, 'sawtooth', 0.065 * v, 0);
      if (isUlt) this.tone(360, 100, 0.25, 'triangle', 0.05 * v, 0.05);
    } else if (school === 'lightning') {
      this.tone(960, 260, 0.07, 'square', 0.05 * v, 0);
      this.tone(1420, 440, isUlt ? 0.17 : 0.08, 'sawtooth', 0.042 * v, 0.03);
    } else if (school === 'water') {
      this.tone(420, 740, 0.1, 'sine', 0.055 * v, 0);
      if (isUlt) this.tone(560, 290, 0.2, 'triangle', 0.05 * v, 0.05);
    } else if (school === 'psychic' || school === 'poison') {
      this.tone(620, 310, isUlt ? 0.24 : 0.12, 'sine', 0.055 * v, 0);
      this.tone(330, 680, 0.13, 'triangle', 0.04 * v, 0.04);
    } else if (school === 'fighter') {
      this.tone(155, 42, isUlt ? 0.24 : 0.11, 'square', 0.075 * v, 0);
    } else if (school === 'grass') {
      this.tone(580, 980, 0.1, 'triangle', 0.045 * v, 0);
    } else {
      this.tone(300, 150, 0.07, 'triangle', 0.04 * v, 0);
    }
  }

  relicOrb() {
    this.tone(523, 659, 0.09, 'sine', 0.09, 0);
    this.tone(659, 784, 0.09, 'sine', 0.09, 0.08);
    this.tone(784, 1046, 0.2, 'sine', 0.11, 0.16);
  }

  megaEvolve() {
    this.tone(262, 523, 0.18, 'triangle', 0.10, 0);
    this.tone(330, 659, 0.22, 'triangle', 0.10, 0.08);
    this.tone(392, 784, 0.26, 'sine', 0.11, 0.16);
    this.tone(523, 1046, 0.36, 'sine', 0.13, 0.24);
    this.tone(784, 1568, 0.42, 'sine', 0.09, 0.32);
  }

  burnPulse() {
    const now = performance.now();
    if (now - this._lastHitAt < 180) return;
    this._lastHitAt = now;
    this.tone(190, 72, 0.24, 'sawtooth', 0.055, 0);
    this.tone(320, 110, 0.20, 'triangle', 0.04, 0.03);
  }

  coin() {
    const now = performance.now();
    if (now - this._lastHitAt < 90) return;
    this._lastHitAt = now;
    this.tone(1180, 1560, 0.06, 'sine', 0.04, 0);
  }
}

export const sfx = new SoundEngine();
