// Lightweight procedural Web Audio synthesizer for crisp dark-fantasy SFX
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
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

  tone(freq, dur, type = 'triangle', gainVal = 0.08, endFreq = null) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  click() { this.tone(520, 0.045, 'triangle', 0.05, 360); }
  catchOk() {
    this.tone(440, 0.09, 'triangle', 0.09, 660);
    setTimeout(() => this.tone(660, 0.14, 'triangle', 0.09, 880), 70);
  }
  catchFail() { this.tone(240, 0.18, 'sawtooth', 0.06, 110); }
  evolve() {
    this.tone(330, 0.1, 'triangle', 0.09, 440);
    setTimeout(() => this.tone(440, 0.1, 'triangle', 0.09, 587), 80);
    setTimeout(() => this.tone(587, 0.2, 'triangle', 0.1, 880), 160);
  }
  waveHorn() {
    this.tone(146, 0.35, 'sawtooth', 0.07, 138);
    setTimeout(() => this.tone(220, 0.45, 'sawtooth', 0.07, 196), 140);
  }
  boom() { this.tone(110, 0.28, 'sawtooth', 0.1, 35); }
  pokeball() {
    this.tone(587, 0.1, 'sine', 0.1, 880);
    setTimeout(() => this.tone(880, 0.15, 'sine', 0.1, 1175), 90);
    setTimeout(() => this.tone(1175, 0.22, 'triangle', 0.1, 1568), 190);
  }
  leak() { this.tone(175, 0.22, 'sawtooth', 0.08, 95); }
  sell() { this.tone(740, 0.08, 'sine', 0.06, 980); }
}

export const sfx = new SoundEngine();
