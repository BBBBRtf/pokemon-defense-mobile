// Procedural Web Audio SFX Engine with Elemental Signatures & Rate-Limiting (never clips during 25v25 clashes!)
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastElemAt = 0;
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

  // Soft rate-limited elemental impact sound (max ~7/sec so battles sound crisp & layered!)
  elementHit(school, isUlt = false) {
    const now = performance.now();
    if (!isUlt && now - this.lastElemAt < 130) return;
    this.lastElemAt = now;
    const vol = isUlt ? 0.095 : 0.048;

    if (school === 'fire' || school === 'dragon') {
      this.tone(isUlt ? 190 : 260, isUlt ? 0.28 : 0.14, 'sawtooth', vol, 65);
    } else if (school === 'ice') {
      // Crystalline high chime
      this.tone(isUlt ? 1480 : 1220, 0.14, 'sine', vol, 2100);
      if (isUlt) setTimeout(() => this.tone(1760, 0.18, 'triangle', vol * 0.8, 980), 65);
    } else if (school === 'lightning') {
      this.tone(isUlt ? 860 : 680, 0.11, 'square', vol * 0.7, 180);
    } else if (school === 'water') {
      this.tone(360, 0.14, 'sine', vol, 620);
    } else if (school === 'psychic' || school === 'poison') {
      this.tone(520, 0.18, 'sine', vol, 280);
    } else if (school === 'fighter') {
      this.tone(145, 0.15, 'triangle', vol * 1.15, 48);
    } else {
      this.tone(320, 0.08, 'triangle', vol * 0.75, 190);
    }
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
  boom() { this.tone(110, 0.32, 'sawtooth', 0.11, 32); }
  pokeball() {
    this.tone(587, 0.1, 'sine', 0.1, 880);
    setTimeout(() => this.tone(880, 0.15, 'sine', 0.1, 1175), 90);
    setTimeout(() => this.tone(1175, 0.22, 'triangle', 0.1, 1568), 190);
  }
  leak() { this.tone(175, 0.22, 'sawtooth', 0.08, 95); }
  sell() { this.tone(740, 0.08, 'sine', 0.06, 980); }
}

export const sfx = new SoundEngine();
