// Studio-Grade Procedural Dark-Fantasy Web Audio Engine
// Layered Foley noise + filtered harmonic synthesis + stone-arena convolution reverb + master compressor + stereo pan.
// Zero external audio asset dependencies, automatic iOS/iPadOS Safari unlock, per-category smart throttling.

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._master = null;
    this._comp = null;
    this._dryBus = null;
    this._reverbSend = null;
    this._convolver = null;
    this._whiteBuf = null;
    this._brownBuf = null;
    this._cd = new Map();
    this._unlockWired = false;
    this._wireUnlock();
  }

  _wireUnlock() {
    if (this._unlockWired || typeof window === 'undefined' || typeof document === 'undefined') return;
    this._unlockWired = true;
    const unlock = () => {
      if (this.muted) return;
      const ctx = this.ensure();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  ensure() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;

      // Master Compressor keeps busy multi-unit fights warm, punchy, and distortion-free
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 5;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;

      const master = ctx.createGain();
      master.gain.value = 0.82;

      const dryBus = ctx.createGain();
      dryBus.gain.value = 1.0;

      // Subtle Stone-Coliseum Stereo Reverb Send (0.42s warm decay)
      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.24;
      const convolver = ctx.createConvolver();
      convolver.buffer = this._buildReverbIR(ctx, 0.44, 2.8);

      dryBus.connect(comp);
      reverbSend.connect(convolver);
      convolver.connect(comp);
      comp.connect(master);
      master.connect(ctx.destination);

      this._comp = comp;
      this._master = master;
      this._dryBus = dryBus;
      this._reverbSend = reverbSend;
      this._convolver = convolver;

      this._whiteBuf = this._buildNoiseBuffer(ctx, 1.4, false);
      this._brownBuf = this._buildNoiseBuffer(ctx, 1.6, true);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _buildNoiseBuffer(ctx, seconds, warmBrown) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    if (!warmBrown) {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } else {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.045 * w) / 1.045;
        data[i] = Math.max(-1, Math.min(1, last * 3.4));
      }
    }
    return buf;
  }

  _buildReverbIR(ctx, duration, decay) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * duration);
    const ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        const raw = (Math.random() * 2 - 1) * env;
        lp = lp * 0.62 + raw * 0.38; // Warm stone damping on high frequencies
        d[i] = lp * 0.65;
      }
    }
    return ir;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _canPlay(key, minGapMs) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this._cd.get(key) || 0;
    if (now - prev < minGapMs) return false;
    this._cd.set(key, now);
    return true;
  }

  _jitter(val, pct = 0.065) {
    return val * (1 + (Math.random() * 2 - 1) * pct);
  }

  _connectOutput(ctx, node, pan = 0, wet = 0.25) {
    let out = node;
    if (pan && Math.abs(pan) > 0.02 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.68, Math.min(0.68, pan));
      node.connect(panner);
      out = panner;
    }
    out.connect(this._dryBus);
    if (wet > 0.01 && this._reverbSend) {
      const wGain = ctx.createGain();
      wGain.gain.value = Math.min(1.0, wet);
      out.connect(wGain);
      wGain.connect(this._reverbSend);
    }
  }

  // Filtered harmonic voice with smooth envelope & optional reverb
  _voice({
    freq = 440,
    endFreq = null,
    dur = 0.14,
    type = 'triangle',
    gain = 0.08,
    delay = 0,
    attack = 0.008,
    filterType = 'lowpass',
    filterFreq = 0,
    filterEnd = 0,
    filterQ = 1.0,
    pan = 0,
    wet = 0.22,
  }) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freq), now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), now + Math.min(attack, dur * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    let chain = osc;
    if (filterFreq > 0) {
      const flt = ctx.createBiquadFilter();
      flt.type = filterType;
      flt.Q.value = filterQ;
      flt.frequency.setValueAtTime(Math.max(40, filterFreq), now);
      if (filterEnd > 0 && filterEnd !== filterFreq) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(40, filterEnd), now + dur);
      }
      chain.connect(flt);
      chain = flt;
    }
    chain.connect(g);
    this._connectOutput(ctx, g, pan, wet);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  // Filtered noise Foley generator (slashes, flame whoosh, ice crackle, water splash, thunder)
  _noise({
    warm = false,
    dur = 0.12,
    gain = 0.12,
    delay = 0,
    attack = 0.006,
    filterType = 'bandpass',
    filterFreq = 1200,
    filterEnd = 0,
    filterQ = 1.4,
    pan = 0,
    wet = 0.25,
  }) {
    const ctx = this.ensure();
    if (!ctx) return;
    const buf = warm ? this._brownBuf : this._whiteBuf;
    if (!buf) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const maxOffset = Math.max(0, buf.duration - dur - 0.05);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.value = filterQ;
    flt.frequency.setValueAtTime(Math.max(40, filterFreq), now);
    if (filterEnd > 0 && filterEnd !== filterFreq) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, filterEnd), now + dur);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), now + Math.min(attack, dur * 0.35));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(flt);
    flt.connect(g);
    this._connectOutput(ctx, g, pan, wet);
    src.start(now, offset, dur + 0.03);
  }

  // Punchy impact / war-drum sub thump
  _drum({ freq = 130, endFreq = 38, dur = 0.22, gain = 0.18, delay = 0, snap = 0.08, pan = 0, wet = 0.25 }) {
    this._voice({ freq, endFreq, dur, type: 'sine', gain, delay, attack: 0.004, pan, wet });
    if (snap > 0) {
      this._noise({
        warm: false,
        dur: 0.038,
        gain: snap,
        delay,
        attack: 0.002,
        filterType: 'bandpass',
        filterFreq: 1450,
        filterEnd: 420,
        filterQ: 1.2,
        pan,
        wet: wet * 0.6,
      });
    }
  }

  // Backwards-compatible tone helper
  tone(freq, endFreq, dur, type = 'triangle', gainVal = 0.08, delay = 0) {
    this._voice({ freq, endFreq, dur, type, gain: gainVal, delay });
  }

  // ==================== UI & PROGRESSION SFX ====================

  // Crisp tactile carved-stone & brass tick (replaces harsh retro beep)
  click() {
    if (!this._canPlay('click', 35)) return;
    this._noise({
      warm: false, dur: 0.022, gain: 0.06, attack: 0.002,
      filterType: 'bandpass', filterFreq: this._jitter(1950, 0.08), filterQ: 2.2, wet: 0.08,
    });
    this._voice({
      freq: this._jitter(440, 0.05), endFreq: 270, dur: 0.035,
      type: 'triangle', gain: 0.042, attack: 0.003, filterFreq: 1200, wet: 0.08,
    });
  }

  catchOk() {
    this._noise({ warm: false, dur: 0.05, gain: 0.07, filterType: 'bandpass', filterFreq: 1600, filterEnd: 3200, wet: 0.25 });
    this._voice({ freq: 523.25, endFreq: 659.25, dur: 0.14, type: 'triangle', gain: 0.09, delay: 0.01, filterFreq: 2600, wet: 0.35 });
    this._voice({ freq: 783.99, endFreq: 1046.5, dur: 0.24, type: 'sine', gain: 0.095, delay: 0.09, wet: 0.45 });
  }

  catchFail() {
    this._voice({ freq: 210, endFreq: 118, dur: 0.18, type: 'triangle', gain: 0.09, filterFreq: 520, wet: 0.2 });
    this._noise({ warm: true, dur: 0.14, gain: 0.08, delay: 0.04, filterType: 'lowpass', filterFreq: 420, wet: 0.15 });
  }

  evolve() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this._voice({
        freq: f, endFreq: f * 1.005, dur: 0.24 + i * 0.05,
        type: i < 2 ? 'triangle' : 'sine', gain: 0.085, delay: i * 0.065,
        filterFreq: 3200, wet: 0.48,
      });
    });
    this._noise({
      warm: false, dur: 0.26, gain: 0.05, delay: 0.05,
      filterType: 'bandpass', filterFreq: 2400, filterEnd: 5200, filterQ: 2.0, wet: 0.5,
    });
  }

  megaEvolve() {
    // Cinematic Dark-Fantasy Awakening: deep impact + majestic chord + cosmic shimmer!
    this._drum({ freq: 110, endFreq: 32, dur: 0.45, gain: 0.22, snap: 0.06, wet: 0.55 });
    this._noise({
      warm: true, dur: 0.48, gain: 0.12, delay: 0.02, attack: 0.08,
      filterType: 'bandpass', filterFreq: 320, filterEnd: 2400, filterQ: 1.3, wet: 0.65,
    });
    const chord = [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      this._voice({
        freq: f, endFreq: f * 1.008, dur: 0.52 + i * 0.06,
        type: i < 2 ? 'sawtooth' : 'triangle', gain: i < 2 ? 0.055 : 0.075,
        delay: 0.06 + i * 0.065, attack: 0.02, filterFreq: 1800 + i * 450, wet: 0.68,
      });
    });
  }

  relicOrb() {
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((f, i) => {
      this._voice({ freq: f, dur: 0.26, type: 'sine', gain: 0.085, delay: i * 0.07, wet: 0.55 });
      this._voice({ freq: f * 2, dur: 0.16, type: 'triangle', gain: 0.032, delay: i * 0.07 + 0.01, wet: 0.55 });
    });
  }

  sell() {
    this._voice({ freq: 1318.5, dur: 0.08, type: 'sine', gain: 0.06, wet: 0.25 });
    this._voice({ freq: 1760.0, dur: 0.12, type: 'sine', gain: 0.055, delay: 0.055, wet: 0.3 });
  }

  coin() {
    if (!this._canPlay('coin', 110)) return;
    const f = this._jitter(2093, 0.05);
    this._voice({ freq: f, dur: 0.075, type: 'sine', gain: 0.036, attack: 0.003, wet: 0.28 });
    this._voice({ freq: f * 1.5, dur: 0.06, type: 'sine', gain: 0.022, delay: 0.02, attack: 0.003, wet: 0.28 });
  }

  // ==================== BATTLE HORNS, BOSS & TACTICAL CUES ====================

  // Orchestral Dark-Fantasy Brass War Horn + Kettle War Drum!
  waveHorn() {
    this._drum({ freq: 96, endFreq: 38, dur: 0.36, gain: 0.20, snap: 0.05, wet: 0.48 });
    this._drum({ freq: 88, endFreq: 36, dur: 0.42, gain: 0.16, delay: 0.18, snap: 0.04, wet: 0.52 });
    const brass = [
      { f: 146.83, g: 0.068, d: 0.04 },
      { f: 147.6,  g: 0.052, d: 0.04 }, // subtle warm brass chorus detune
      { f: 220.0,  g: 0.058, d: 0.12 },
      { f: 293.66, g: 0.042, d: 0.18 },
    ];
    for (const b of brass) {
      this._voice({
        freq: b.f, endFreq: b.f * 0.992, dur: 0.68, type: 'sawtooth',
        gain: b.g, delay: b.d, attack: 0.08,
        filterType: 'lowpass', filterFreq: 380, filterEnd: 920, filterQ: 1.5, wet: 0.6,
      });
    }
  }

  // Ominous Wave 10+ Boss Arrival: Double War Drum + Deep Abyssal Horn!
  bossWarning() {
    if (!this._canPlay('boss_warn', 600)) return;
    this._drum({ freq: 84, endFreq: 30, dur: 0.42, gain: 0.24, delay: 0, snap: 0.05, wet: 0.62 });
    this._drum({ freq: 78, endFreq: 28, dur: 0.52, gain: 0.26, delay: 0.24, snap: 0.06, wet: 0.65 });
    this._voice({
      freq: 73.42, endFreq: 69.3, dur: 0.95, type: 'sawtooth', gain: 0.085, delay: 0.12, attack: 0.12,
      filterType: 'lowpass', filterFreq: 240, filterEnd: 540, filterQ: 1.8, wet: 0.72,
    });
    this._voice({
      freq: 110.0, endFreq: 103.8, dur: 0.88, type: 'sawtooth', gain: 0.065, delay: 0.18, attack: 0.12,
      filterType: 'lowpass', filterFreq: 310, filterEnd: 620, filterQ: 1.4, wet: 0.72,
    });
  }

  hasteHorn() {
    if (!this._canPlay('haste', 450)) return;
    this._voice({
      freq: 392.0, endFreq: 394, dur: 0.18, type: 'sawtooth', gain: 0.042,
      attack: 0.025, filterFreq: 1350, wet: 0.42,
    });
    this._voice({
      freq: 587.33, endFreq: 590, dur: 0.28, type: 'sawtooth', gain: 0.048,
      delay: 0.11, attack: 0.025, filterFreq: 1650, wet: 0.48,
    });
  }

  healChime() {
    if (!this._canPlay('heal', 260)) return;
    const base = this._jitter(523.25, 0.04);
    this._voice({ freq: base, dur: 0.16, type: 'sine', gain: 0.042, attack: 0.01, wet: 0.45 });
    this._voice({ freq: base * 1.25, dur: 0.18, type: 'sine', gain: 0.038, delay: 0.045, attack: 0.01, wet: 0.48 });
    this._voice({ freq: base * 1.5, dur: 0.22, type: 'triangle', gain: 0.034, delay: 0.09, attack: 0.01, wet: 0.5 });
  }

  leak() {
    if (!this._canPlay('leak', 140)) return;
    this._drum({ freq: 145, endFreq: 48, dur: 0.28, gain: 0.18, snap: 0.04, wet: 0.35 });
    this._voice({
      freq: 196, endFreq: 118, dur: 0.28, type: 'sawtooth', gain: 0.068,
      filterType: 'lowpass', filterFreq: 680, filterEnd: 240, wet: 0.35,
    });
  }

  boom(pan = 0) {
    if (!this._canPlay('boom', 120)) return;
    this._drum({ freq: 120, endFreq: 26, dur: 0.48, gain: 0.26, snap: 0.11, pan, wet: 0.55 });
    this._noise({
      warm: true, dur: 0.46, gain: 0.22, attack: 0.005,
      filterType: 'lowpass', filterFreq: 1150, filterEnd: 140, filterQ: 1.0, pan, wet: 0.55,
    });
    this._noise({
      warm: false, dur: 0.12, gain: 0.11, attack: 0.002,
      filterType: 'bandpass', filterFreq: 2200, filterEnd: 600, pan, wet: 0.3,
    });
  }

  // ==================== VISCERAL LAYERED COMBAT & ELEMENTAL FOLEY ====================

  // Crisp melee sword/claw swipe + physical hit thump
  meleeSlash(heavy = false, pan = 0) {
    if (!this._canPlay('melee', 75)) return;
    this._noise({
      warm: false,
      dur: heavy ? 0.085 : 0.058,
      gain: heavy ? 0.105 : 0.082,
      attack: 0.003,
      filterType: 'bandpass',
      filterFreq: this._jitter(heavy ? 1450 : 2350, 0.1),
      filterEnd: heavy ? 420 : 720,
      filterQ: 1.6,
      pan,
      wet: 0.18,
    });
    this._drum({
      freq: this._jitter(heavy ? 128 : 168, 0.08),
      endFreq: heavy ? 38 : 56,
      dur: heavy ? 0.14 : 0.085,
      gain: heavy ? 0.145 : 0.095,
      snap: 0.03,
      pan,
      wet: 0.16,
    });
  }

  // Soft projectile launch whoosh (keeps ranged fire audible without clutter)
  rangedCast(school = 'normal', pan = 0) {
    if (!this._canPlay('cast', 130)) return;
    if (school === 'fire' || school === 'dragon') {
      this._noise({ warm: true, dur: 0.08, gain: 0.065, filterType: 'bandpass', filterFreq: 760, filterEnd: 340, pan, wet: 0.2 });
    } else if (school === 'ice') {
      this._voice({ freq: this._jitter(1720, 0.07), endFreq: 2350, dur: 0.055, type: 'sine', gain: 0.028, pan, wet: 0.25 });
    } else if (school === 'psychic' || school === 'poison') {
      this._voice({ freq: this._jitter(520, 0.08), endFreq: 780, dur: 0.07, type: 'sine', gain: 0.03, pan, wet: 0.3 });
    } else {
      this._noise({ warm: false, dur: 0.048, gain: 0.048, filterType: 'bandpass', filterFreq: 1950, filterEnd: 920, filterQ: 2.0, pan, wet: 0.14 });
    }
  }

  // Metallic shield clank when Shield HP absorbs damage
  shieldBlock(pan = 0) {
    if (!this._canPlay('shield', 110)) return;
    const base = this._jitter(660, 0.06);
    this._voice({ freq: base, endFreq: base * 0.94, dur: 0.11, type: 'triangle', gain: 0.062, attack: 0.002, pan, wet: 0.32 });
    this._voice({ freq: base * 1.56, endFreq: base * 1.48, dur: 0.09, type: 'sine', gain: 0.045, attack: 0.002, pan, wet: 0.35 });
    this._noise({ warm: false, dur: 0.03, gain: 0.075, attack: 0.001, filterType: 'highpass', filterFreq: 2800, pan, wet: 0.2 });
  }

  // Satisfying Crit / 200% Elemental Counter impact accent
  critHit(isCounter = false, pan = 0) {
    if (!this._canPlay('crit', 115)) return;
    this._drum({ freq: this._jitter(148, 0.06), endFreq: 40, dur: 0.16, gain: 0.15, snap: 0.07, pan, wet: 0.24 });
    const ring = this._jitter(isCounter ? 1560 : 1240, 0.06);
    this._voice({ freq: ring, endFreq: ring * 0.88, dur: 0.14, type: 'triangle', gain: 0.052, attack: 0.003, pan, wet: 0.38 });
    if (isCounter) {
      this._voice({ freq: ring * 1.5, dur: 0.15, type: 'sine', gain: 0.036, delay: 0.02, pan, wet: 0.42 });
    }
  }

  // Crystalline Ice Freeze Snap & Shatter!
  freezeSnap(pan = 0) {
    if (!this._canPlay('freeze', 95)) return;
    const f1 = this._jitter(1760, 0.06);
    this._noise({ warm: false, dur: 0.055, gain: 0.075, attack: 0.002, filterType: 'highpass', filterFreq: 4400, pan, wet: 0.35 });
    this._voice({ freq: f1, endFreq: f1 * 1.32, dur: 0.11, type: 'sine', gain: 0.048, attack: 0.003, pan, wet: 0.45 });
    this._voice({ freq: f1 * 1.5, endFreq: f1 * 1.12, dur: 0.16, type: 'triangle', gain: 0.038, delay: 0.028, pan, wet: 0.48 });
  }

  // Warm Sweeping Furnace Heatwave (Fire Spirit Global Burn — atmospheric, zero harsh buzz)
  burnPulse() {
    if (!this._canPlay('burn', 260)) return;
    this._noise({
      warm: true, dur: 0.30, gain: 0.10, attack: 0.045,
      filterType: 'bandpass', filterFreq: 260, filterEnd: 680, filterQ: 1.4, wet: 0.4,
    });
    this._noise({
      warm: false, dur: 0.14, gain: 0.035, delay: 0.04,
      filterType: 'bandpass', filterFreq: 2800, filterEnd: 1400, filterQ: 2.2, wet: 0.3,
    });
    this._voice({
      freq: this._jitter(115, 0.06), endFreq: 74, dur: 0.28, type: 'triangle',
      gain: 0.055, attack: 0.03, filterFreq: 340, wet: 0.35,
    });
  }

  // Subtle dark-vapor defeat puff (or boss death shatter!)
  unitDefeat(isBoss = false, pan = 0) {
    if (isBoss) {
      this.boom(pan);
      this.megaEvolve();
      return;
    }
    if (!this._canPlay('defeat', 135)) return;
    this._noise({
      warm: true, dur: 0.11, gain: 0.065, attack: 0.005,
      filterType: 'bandpass', filterFreq: 520, filterEnd: 160, filterQ: 1.1, pan, wet: 0.28,
    });
  }

  // Signature Multi-Layered Elemental Combat SFX (all 8 elements + Ultimates!)
  elementHit(school, isUlt = false, pan = 0) {
    const key = isUlt ? `ult_${school}` : `hit_${school}`;
    if (!this._canPlay(key, isUlt ? 85 : 105)) return;
    const v = isUlt ? 1.45 : 1.0;

    if (school === 'fire' || school === 'dragon') {
      this._noise({
        warm: true, dur: isUlt ? 0.34 : 0.16, gain: 0.125 * v, attack: 0.008,
        filterType: 'bandpass', filterFreq: this._jitter(isUlt ? 1050 : 840, 0.08), filterEnd: 210, filterQ: 1.2, pan, wet: isUlt ? 0.45 : 0.25,
      });
      this._voice({
        freq: this._jitter(isUlt ? 175 : 155, 0.07), endFreq: 54, dur: isUlt ? 0.3 : 0.14,
        type: 'sawtooth', gain: 0.055 * v, filterType: 'lowpass', filterFreq: 520, filterEnd: 160, pan, wet: 0.3,
      });
      if (isUlt) this._drum({ freq: 112, endFreq: 32, dur: 0.34, gain: 0.19, delay: 0.02, snap: 0.06, pan, wet: 0.48 });
    } else if (school === 'ice') {
      const f = this._jitter(1480, 0.07);
      this._noise({
        warm: false, dur: isUlt ? 0.18 : 0.065, gain: 0.068 * v, attack: 0.002,
        filterType: 'highpass', filterFreq: 3800, pan, wet: 0.38,
      });
      this._voice({ freq: f, endFreq: f * 1.38, dur: isUlt ? 0.22 : 0.10, type: 'sine', gain: 0.046 * v, pan, wet: 0.42 });
      this._voice({ freq: f * 1.5, endFreq: f * 0.95, dur: isUlt ? 0.26 : 0.12, type: 'triangle', gain: 0.036 * v, delay: 0.025, pan, wet: 0.45 });
      if (isUlt) this._drum({ freq: 118, endFreq: 42, dur: 0.24, gain: 0.13, pan, wet: 0.45 });
    } else if (school === 'lightning') {
      this._noise({
        warm: false, dur: isUlt ? 0.14 : 0.048, gain: 0.095 * v, attack: 0.002,
        filterType: 'bandpass', filterFreq: this._jitter(3400, 0.1), filterEnd: 920, filterQ: 2.2, pan, wet: 0.26,
      });
      this._voice({
        freq: this._jitter(860, 0.1), endFreq: 210, dur: 0.075, type: 'sawtooth',
        gain: 0.042 * v, filterType: 'lowpass', filterFreq: 2400, pan, wet: 0.24,
      });
      if (isUlt) {
        this._noise({
          warm: true, dur: 0.42, gain: 0.16, delay: 0.04, attack: 0.012,
          filterType: 'lowpass', filterFreq: 440, filterEnd: 95, pan, wet: 0.58,
        });
        this._drum({ freq: 98, endFreq: 30, dur: 0.36, gain: 0.18, delay: 0.03, snap: 0.05, pan, wet: 0.55 });
      }
    } else if (school === 'water') {
      this._noise({
        warm: false, dur: isUlt ? 0.32 : 0.14, gain: 0.09 * v, attack: 0.01,
        filterType: 'bandpass', filterFreq: 540, filterEnd: isUlt ? 1680 : 1280, filterQ: 3.2, pan, wet: 0.34,
      });
      this._voice({
        freq: this._jitter(380, 0.08), endFreq: 690, dur: isUlt ? 0.22 : 0.11,
        type: 'sine', gain: 0.045 * v, pan, wet: 0.32,
      });
      if (isUlt) this._drum({ freq: 110, endFreq: 44, dur: 0.25, gain: 0.12, pan, wet: 0.42 });
    } else if (school === 'fighter') {
      this._drum({
        freq: this._jitter(isUlt ? 124 : 148, 0.07), endFreq: isUlt ? 30 : 42,
        dur: isUlt ? 0.34 : 0.15, gain: 0.15 * v, snap: 0.065 * v, pan, wet: isUlt ? 0.45 : 0.2,
      });
      this._noise({
        warm: true, dur: isUlt ? 0.28 : 0.10, gain: 0.10 * v,
        filterType: 'bandpass', filterFreq: 540, filterEnd: 130, pan, wet: 0.28,
      });
    } else if (school === 'psychic') {
      const f = this._jitter(290, 0.06);
      this._voice({ freq: f, endFreq: f * 0.55, dur: isUlt ? 0.38 : 0.18, type: 'sine', gain: 0.062 * v, attack: 0.018, pan, wet: 0.55 });
      this._voice({ freq: f * 1.022, endFreq: f * 0.58, dur: isUlt ? 0.36 : 0.17, type: 'triangle', gain: 0.042 * v, attack: 0.02, filterFreq: 1400, pan, wet: 0.55 });
      if (isUlt) {
        this._voice({ freq: f * 3.5, endFreq: f * 1.8, dur: 0.32, type: 'sine', gain: 0.036, delay: 0.03, pan, wet: 0.62 });
      }
    } else if (school === 'poison') {
      this._noise({
        warm: false, dur: isUlt ? 0.30 : 0.14, gain: 0.078 * v,
        filterType: 'bandpass', filterFreq: 2600, filterEnd: 920, filterQ: 3.4, pan, wet: 0.32,
      });
      this._voice({ freq: this._jitter(240, 0.08), endFreq: 145, dur: 0.14, type: 'triangle', gain: 0.045 * v, filterFreq: 680, pan, wet: 0.28 });
    } else if (school === 'grass') {
      this._noise({
        warm: false, dur: isUlt ? 0.20 : 0.085, gain: 0.072 * v,
        filterType: 'bandpass', filterFreq: 1750, filterEnd: 720, filterQ: 1.8, pan, wet: 0.25,
      });
      this._voice({ freq: this._jitter(460, 0.07), endFreq: 740, dur: 0.12, type: 'triangle', gain: 0.04 * v, pan, wet: 0.32 });
    } else {
      this.meleeSlash(isUlt, pan);
    }
  }

  victoryFanfare() {
    const fanfare = [
      { f: 392.0, d: 0.0, len: 0.22 },
      { f: 523.25, d: 0.14, len: 0.24 },
      { f: 659.25, d: 0.28, len: 0.26 },
      { f: 783.99, d: 0.42, len: 0.65 },
      { f: 1046.5, d: 0.46, len: 0.72 },
    ];
    this._drum({ freq: 105, endFreq: 38, dur: 0.38, gain: 0.2, delay: 0.42, wet: 0.5 });
    for (const n of fanfare) {
      this._voice({ freq: n.f, dur: n.len, type: 'triangle', gain: 0.095, delay: n.d, attack: 0.015, filterFreq: 2800, wet: 0.6 });
    }
  }

  defeatToll() {
    this._drum({ freq: 78, endFreq: 28, dur: 0.6, gain: 0.22, wet: 0.65 });
    this._voice({ freq: 220.0, endFreq: 196.0, dur: 0.7, type: 'triangle', gain: 0.08, delay: 0.08, filterFreq: 900, wet: 0.65 });
    this._voice({ freq: 164.8, endFreq: 146.8, dur: 0.85, type: 'sine', gain: 0.085, delay: 0.26, wet: 0.7 });
  }
}

export const sfx = new SoundEngine();
