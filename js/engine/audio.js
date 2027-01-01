// Authentic Dark-Fantasy Creature Tactics & Auto-Battler Web Audio Engine
// Pure harmonic, bell-FM, and membrane-percussion synthesis tailored for mobile & tablet speakers:
// - ZERO harsh white-noise static hiss, ZERO CPU-heavy ConvolverNode reverb!
// - Lightweight hall slapback delay bus, master dynamics limiter, 16-voice polyphony cap, and automatic node disconnect() cleanup for locked 60 FPS!

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._master = null;
    this._comp = null;
    this._dryBus = null;
    this._echoSend = null;
    this._softNoiseBuf = null;
    this._cd = new Map();
    this._activeVoices = 0;
    this._maxVoices = 16;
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

      // Transparent Master Limiter / Compressor (prevents clipping in 30v30 clashes)
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 14;
      comp.ratio.value = 4.5;
      comp.attack.value = 0.003;
      comp.release.value = 0.12;

      const master = ctx.createGain();
      master.gain.value = 0.85;

      const dryBus = ctx.createGain();
      dryBus.gain.value = 1.0;

      // Ultra-lightweight RPG Sanctuary Slapback Echo (replaces heavy FFT ConvolverNode — <0.1% CPU!)
      const echoSend = ctx.createGain();
      echoSend.gain.value = 0.22;
      const delay = ctx.createDelay(0.25);
      delay.delayTime.value = 0.088;
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 1750;
      const fb = ctx.createGain();
      fb.gain.value = 0.20;

      echoSend.connect(delay);
      delay.connect(damp);
      damp.connect(comp);
      damp.connect(fb);
      fb.connect(delay);

      dryBus.connect(comp);
      comp.connect(master);
      master.connect(ctx.destination);

      this._comp = comp;
      this._master = master;
      this._dryBus = dryBus;
      this._echoSend = echoSend;
      this._softNoiseBuf = this._buildWarmBurstBuffer(ctx);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  // Smooth warm low-passed velvet noise buffer (ONLY used at tiny levels for fireballs & explosions — zero harsh hiss!)
  _buildWarmBurstBuffer(ctx) {
    const len = Math.floor(ctx.sampleRate * 0.7);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const raw = Math.random() * 2 - 1;
      lp = lp * 0.82 + raw * 0.18;
      d[i] = Math.max(-1, Math.min(1, lp * 2.3));
    }
    return buf;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _canPlay(key, minGapMs, essential = false) {
    if (this.muted) return false;
    if (!essential && this._activeVoices >= this._maxVoices) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this._cd.get(key) || 0;
    if (now - prev < minGapMs) return false;
    this._cd.set(key, now);
    return true;
  }

  _jitter(val, pct = 0.045) {
    return val * (1 + (Math.random() * 2 - 1) * pct);
  }

  // Clean harmonic / FM-bell / membrane voice with automatic node disconnect() cleanup!
  _tone({
    freq = 440,
    midFreq = 0,
    endFreq = 0,
    dur = 0.12,
    type = 'triangle',
    gain = 0.08,
    delay = 0,
    attack = 0.005,
    lpFreq = 0,
    pan = 0,
    echo = false,
    essential = false,
  }) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (!essential && this._activeVoices >= this._maxVoices) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(22, freq), now);
    if (midFreq > 0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(22, midFreq), now + dur * 0.42);
      osc.frequency.exponentialRampToValueAtTime(Math.max(22, endFreq || midFreq), now + dur);
    } else if (endFreq > 0 && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }

    const g = ctx.createGain();
    const atkEnd = now + Math.min(attack, dur * 0.38);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), atkEnd);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const cleanupNodes = [osc, g];
    let head = osc;

    if (lpFreq > 0) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(Math.max(60, lpFreq), now);
      head.connect(flt);
      head = flt;
      cleanupNodes.push(flt);
    }

    head.connect(g);
    let out = g;

    if (pan && Math.abs(pan) > 0.04 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.62, Math.min(0.62, pan));
      g.connect(panner);
      out = panner;
      cleanupNodes.push(panner);
    }

    out.connect(this._dryBus);
    if (echo && this._echoSend) {
      out.connect(this._echoSend);
    }

    this._activeVoices++;
    osc.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1);
      for (const n of cleanupNodes) {
        try { n.disconnect(); } catch { /* ignore */ }
      }
    };

    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  // Warm low-frequency rumble burst ONLY for deep fireball/explosion/thunder body (never static hiss!)
  _warmRumble({ dur = 0.22, gain = 0.10, delay = 0, lpStart = 480, lpEnd = 110, pan = 0, echo = false }) {
    const ctx = this.ensure();
    if (!ctx || !this._softNoiseBuf || this._activeVoices >= this._maxVoices) return;
    const now = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this._softNoiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(lpStart, now);
    flt.frequency.exponentialRampToValueAtTime(Math.max(55, lpEnd), now + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const cleanupNodes = [src, flt, g];
    src.connect(flt);
    flt.connect(g);
    let out = g;
    if (pan && Math.abs(pan) > 0.04 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.62, Math.min(0.62, pan));
      g.connect(panner);
      out = panner;
      cleanupNodes.push(panner);
    }
    out.connect(this._dryBus);
    if (echo && this._echoSend) out.connect(this._echoSend);

    this._activeVoices++;
    src.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1);
      for (const n of cleanupNodes) {
        try { n.disconnect(); } catch { /* ignore */ }
      }
    };
    src.start(now, 0, Math.min(this._softNoiseBuf.duration, dur + 0.02));
  }

  // Tight Warcraft / Auto-Chess physical membrane thump
  _thump({ freq = 180, endFreq = 46, dur = 0.11, gain = 0.14, delay = 0, pan = 0, echo = false }) {
    this._tone({ freq, endFreq, dur, type: 'sine', gain, delay, attack: 0.003, pan, echo });
    this._tone({ freq: freq * 1.6, endFreq: endFreq * 1.4, dur: dur * 0.55, type: 'triangle', gain: gain * 0.36, delay, attack: 0.002, lpFreq: 900, pan });
  }

  // Backwards-compatible tone helper
  tone(freq, endFreq, dur, type = 'triangle', gainVal = 0.08, delay = 0) {
    this._tone({ freq, endFreq, dur, type, gain: gainVal, delay });
  }

  // ==================== 1. TACTILE FANTASY UI & COLLECTION SFX ====================

  // Crisp carved-rune & wooden tabletop tap (Hearthstone / Warcraft style — zero static!)
  click() {
    if (!this._canPlay('click', 32, true)) return;
    const f = this._jitter(590, 0.035);
    this._tone({ freq: f, endFreq: f * 0.58, dur: 0.036, type: 'sine', gain: 0.068, attack: 0.002, essential: true });
    this._tone({ freq: f * 2.05, endFreq: f * 1.15, dur: 0.022, type: 'triangle', gain: 0.028, attack: 0.002, essential: true });
  }

  // Gentle mystical crystal-pluck when selecting a wild or owned spirit on the battlefield
  selectUnit() {
    if (!this._canPlay('select_unit', 55, true)) return;
    const f = this._jitter(880.0, 0.025);
    this._tone({ freq: f, dur: 0.085, type: 'sine', gain: 0.052, attack: 0.003, essential: true });
    this._tone({ freq: f * 1.498, dur: 0.12, type: 'sine', gain: 0.036, delay: 0.028, attack: 0.003, echo: true, essential: true });
  }

  // Addictive Creature Contract Seal & Lock-In Chime (Capsule snap -> double crystal wobble -> bright Soul-Pact Triad!)
  catchOk() {
    if (!this._canPlay('catch_ok', 70, true)) return;
    // 1. Soul-seal snap
    this._tone({ freq: 740, endFreq: 1174.66, dur: 0.065, type: 'triangle', gain: 0.075, attack: 0.003, essential: true });
    // 2. Rewarding RPG Major Triad Bell Lock-in (D5 -> F#5 -> A5 -> D6)
    const chime = [587.33, 739.99, 880.0, 1174.66];
    chime.forEach((f, i) => {
      this._tone({
        freq: f,
        dur: i === 3 ? 0.28 : 0.16,
        type: i === 3 ? 'sine' : 'triangle',
        gain: i === 3 ? 0.095 : 0.072,
        delay: 0.045 + i * 0.048,
        attack: 0.004,
        lpFreq: 3600,
        echo: i >= 2,
        essential: true,
      });
    });
  }

  // Clear springy bounce-off when gold is insufficient or spirit breaks free
  catchFail() {
    if (!this._canPlay('catch_fail', 90, true)) return;
    this._tone({ freq: 370, endFreq: 220, dur: 0.10, type: 'triangle', gain: 0.075, lpFreq: 1100, essential: true });
    this._tone({ freq: 246.94, endFreq: 146.83, dur: 0.15, type: 'sine', gain: 0.08, delay: 0.075, essential: true });
  }

  // Classic RPG Level-Up / Evolution Celesta Arpeggio
  evolve() {
    if (!this._canPlay('evolve', 80, true)) return;
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((f, i) => {
      this._tone({
        freq: f, dur: 0.22 + i * 0.05, type: 'triangle',
        gain: 0.082, delay: i * 0.058, attack: 0.006, lpFreq: 3400, echo: true, essential: true,
      });
      this._tone({
        freq: f * 2, dur: 0.14, type: 'sine',
        gain: 0.026, delay: i * 0.058 + 0.008, attack: 0.006, echo: true, essential: true,
      });
    });
  }

  // Majestic Ancient Altar MEGA Awakening Fanfare!
  megaEvolve() {
    if (!this._canPlay('mega', 160, true)) return;
    this._thump({ freq: 115, endFreq: 34, dur: 0.36, gain: 0.22, echo: true });
    const chord = [293.66, 440.0, 587.33, 739.99, 880.0, 1174.66];
    chord.forEach((f, i) => {
      this._tone({
        freq: f, endFreq: f * 1.004, dur: 0.45 + i * 0.06,
        type: i < 2 ? 'sawtooth' : 'triangle',
        gain: i < 2 ? 0.052 : 0.078,
        delay: 0.04 + i * 0.055,
        attack: 0.014,
        lpFreq: 1900 + i * 420,
        echo: true,
        essential: true,
      });
    });
  }

  // Hidden Mystic Egg Discovery Celesta Shimmer
  relicOrb() {
    const notes = [659.25, 830.61, 987.77, 1318.51, 1661.22];
    notes.forEach((f, i) => {
      this._tone({ freq: f, dur: 0.24, type: 'sine', gain: 0.08, delay: i * 0.055, echo: true, essential: true });
      this._tone({ freq: f * 1.5, dur: 0.14, type: 'triangle', gain: 0.025, delay: i * 0.055 + 0.01, echo: true });
    });
  }

  // Crisp RPG Gold Coin Pouch Clink
  sell() {
    if (!this._canPlay('sell', 70, true)) return;
    this._tone({ freq: 1567.98, dur: 0.075, type: 'sine', gain: 0.065, attack: 0.002, essential: true });
    this._tone({ freq: 2093.0, dur: 0.14, type: 'sine', gain: 0.07, delay: 0.05, attack: 0.002, echo: true, essential: true });
  }

  coin() {
    if (!this._canPlay('coin', 120)) return;
    const f = this._jitter(1975.53, 0.03);
    this._tone({ freq: f, dur: 0.065, type: 'sine', gain: 0.042, attack: 0.002 });
    this._tone({ freq: f * 1.335, dur: 0.095, type: 'sine', gain: 0.034, delay: 0.032, attack: 0.002 });
  }

  // Warm sanctuary harp fourth + bright gold chime when clearing a wave with 0 leaks!
  perfectDefense() {
    if (!this._canPlay('perfect_def', 400, true)) return;
    [587.33, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      this._tone({ freq: f, dur: 0.22, type: 'sine', gain: 0.062, delay: i * 0.055, attack: 0.005, echo: true, essential: true });
    });
  }

  // ==================== 2. WAR HORNS, BOSS BELLS & TACTICAL BUFFS ====================

  // Heroic Warcraft-Style Brass Battle Horn Fifth (D3 -> A3) + Double War Drum!
  waveHorn() {
    if (!this._canPlay('wave_horn', 350, true)) return;
    this._thump({ freq: 108, endFreq: 40, dur: 0.26, gain: 0.19, echo: true });
    this._thump({ freq: 98, endFreq: 38, dur: 0.30, gain: 0.17, delay: 0.16, echo: true });
    // Warm filtered brass horn fifth
    this._tone({ freq: 146.83, endFreq: 146.2, dur: 0.52, type: 'sawtooth', gain: 0.068, delay: 0.04, attack: 0.06, lpFreq: 640, echo: true, essential: true });
    this._tone({ freq: 220.0, endFreq: 221.0, dur: 0.58, type: 'sawtooth', gain: 0.062, delay: 0.16, attack: 0.07, lpFreq: 860, echo: true, essential: true });
    this._tone({ freq: 293.66, dur: 0.48, type: 'triangle', gain: 0.055, delay: 0.20, attack: 0.06, lpFreq: 1200, echo: true });
  }

  // Ominous Wave 10+ Abyssal Sanctuary Bell & Heartbeat War Drums!
  bossWarning() {
    if (!this._canPlay('boss_warn', 600, true)) return;
    this._thump({ freq: 92, endFreq: 30, dur: 0.36, gain: 0.24, delay: 0, echo: true });
    this._thump({ freq: 86, endFreq: 28, dur: 0.42, gain: 0.25, delay: 0.24, echo: true });
    // Dark bronze temple bell partials (D3 + Ab3 + D4)
    this._tone({ freq: 146.83, endFreq: 144.0, dur: 0.85, type: 'triangle', gain: 0.095, delay: 0.08, attack: 0.01, lpFreq: 900, echo: true, essential: true });
    this._tone({ freq: 207.65, endFreq: 204.0, dur: 0.78, type: 'sine', gain: 0.072, delay: 0.08, attack: 0.01, echo: true, essential: true });
    this._tone({ freq: 293.66, endFreq: 289.0, dur: 0.68, type: 'sine', gain: 0.05, delay: 0.09, attack: 0.01, echo: true });
  }

  // Uplifting Team Attack-Speed Rally Fife & Drum
  hasteHorn() {
    if (!this._canPlay('haste', 480)) return;
    this._thump({ freq: 145, endFreq: 58, dur: 0.12, gain: 0.10 });
    this._tone({ freq: 440.0, dur: 0.14, type: 'triangle', gain: 0.052, attack: 0.012, lpFreq: 1800, echo: true });
    this._tone({ freq: 587.33, dur: 0.22, type: 'triangle', gain: 0.058, delay: 0.09, attack: 0.012, lpFreq: 2100, echo: true });
  }

  // Emerald Sanctuary Harp Healing Triad (G5 -> B5 -> D6)
  healChime() {
    if (!this._canPlay('heal', 280)) return;
    const base = this._jitter(783.99, 0.025);
    this._tone({ freq: base, dur: 0.15, type: 'sine', gain: 0.046, attack: 0.008, echo: true });
    this._tone({ freq: base * 1.25, dur: 0.17, type: 'sine', gain: 0.042, delay: 0.045, attack: 0.008, echo: true });
    this._tone({ freq: base * 1.5, dur: 0.22, type: 'sine', gain: 0.038, delay: 0.09, attack: 0.008, echo: true });
  }

  // Defense Line Breach Warning Pulse
  leak() {
    if (!this._canPlay('leak', 160, true)) return;
    this._thump({ freq: 150, endFreq: 44, dur: 0.22, gain: 0.18 });
    this._tone({ freq: 261.63, endFreq: 155.56, dur: 0.24, type: 'sawtooth', gain: 0.068, lpFreq: 720, essential: true });
  }

  // Deep Siege Explosion (Self-Destruct Golem / Boss Death)
  boom(pan = 0) {
    if (!this._canPlay('boom', 140, true)) return;
    this._thump({ freq: 128, endFreq: 28, dur: 0.38, gain: 0.24, pan, echo: true });
    this._warmRumble({ dur: 0.36, gain: 0.16, lpStart: 520, lpEnd: 95, pan, echo: true });
  }

  // ==================== 3. CLEAN, PUNCHY AUTO-BATTLER COMBAT SFX ====================

  // Meaty Warcraft/Auto-Chess Melee Hit (tight membrane thwack + crisp blade transient — zero static!)
  meleeSlash(heavy = false, pan = 0) {
    if (!this._canPlay('melee', 85)) return;
    this._thump({
      freq: this._jitter(heavy ? 162 : 225, 0.07),
      endFreq: heavy ? 42 : 62,
      dur: heavy ? 0.125 : 0.085,
      gain: heavy ? 0.145 : 0.105,
      pan,
    });
    this._tone({
      freq: this._jitter(heavy ? 920 : 1280, 0.08),
      endFreq: heavy ? 290 : 420,
      dur: 0.038,
      type: 'triangle',
      gain: heavy ? 0.048 : 0.038,
      attack: 0.002,
      lpFreq: 2400,
      pan,
    });
  }

  // Subtle Nimble Bowstring / Mana Bolt Pluck (clean & quiet so 10 ranged units feel rhythmic!)
  rangedCast(school = 'normal', pan = 0) {
    if (!this._canPlay('cast', 140)) return;
    if (school === 'ice') {
      this._tone({ freq: this._jitter(1560, 0.05), endFreq: 2080, dur: 0.045, type: 'sine', gain: 0.026, attack: 0.003, pan });
    } else if (school === 'psychic' || school === 'poison') {
      this._tone({ freq: this._jitter(540, 0.06), endFreq: 760, dur: 0.055, type: 'sine', gain: 0.028, attack: 0.004, pan });
    } else if (school === 'fire' || school === 'dragon') {
      this._tone({ freq: this._jitter(320, 0.06), endFreq: 165, dur: 0.06, type: 'triangle', gain: 0.036, lpFreq: 900, pan });
    } else {
      this._tone({ freq: this._jitter(820, 0.06), endFreq: 390, dur: 0.04, type: 'triangle', gain: 0.032, attack: 0.002, lpFreq: 1800, pan });
    }
  }

  // Solid Knight Bronze Shield Clang
  shieldBlock(pan = 0) {
    if (!this._canPlay('shield', 120)) return;
    const f = this._jitter(540, 0.05);
    this._tone({ freq: f, endFreq: f * 0.94, dur: 0.095, type: 'triangle', gain: 0.065, attack: 0.002, pan });
    this._tone({ freq: f * 1.62, endFreq: f * 1.54, dur: 0.08, type: 'sine', gain: 0.048, attack: 0.002, pan });
  }

  // Classic Warcraft / TFT Critical Strike Metallic Blade-Ring!
  critHit(isCounter = false, pan = 0) {
    if (!this._canPlay('crit', 115)) return;
    this._thump({ freq: this._jitter(175, 0.05), endFreq: 44, dur: 0.14, gain: 0.155, pan });
    const ring = this._jitter(isCounter ? 1396.91 : 1174.66, 0.04);
    this._tone({ freq: ring, endFreq: ring * 1.25, dur: 0.12, type: 'triangle', gain: 0.058, attack: 0.002, lpFreq: 3600, pan, echo: isCounter });
    if (isCounter) {
      this._tone({ freq: ring * 1.5, dur: 0.13, type: 'sine', gain: 0.038, delay: 0.022, attack: 0.002, pan, echo: true });
    }
  }

  // Pure Frost-Crystal Bell Shatter
  freezeSnap(pan = 0) {
    if (!this._canPlay('freeze', 105)) return;
    const f = this._jitter(1760, 0.05);
    this._tone({ freq: f, endFreq: f * 1.33, dur: 0.095, type: 'sine', gain: 0.05, attack: 0.002, pan, echo: true });
    this._tone({ freq: f * 1.5, endFreq: f * 1.18, dur: 0.13, type: 'sine', gain: 0.038, delay: 0.024, attack: 0.002, pan, echo: true });
  }

  // Cozy Deep Magma Pulse (Fire Spirit AoE Burn — warm sub-mid pulse, ZERO static hiss!)
  burnPulse() {
    if (!this._canPlay('burn', 300)) return;
    const f = this._jitter(138, 0.05);
    this._tone({ freq: f, endFreq: 68, dur: 0.22, type: 'sine', gain: 0.075, attack: 0.025 });
    this._tone({ freq: f * 1.5, endFreq: 96, dur: 0.18, type: 'triangle', gain: 0.036, attack: 0.025, lpFreq: 480 });
  }

  // Subtle Soul-Pop on Unit Defeat (or Boss Collapse!)
  unitDefeat(isBoss = false, pan = 0) {
    if (isBoss) {
      this.boom(pan);
      this.megaEvolve();
      return;
    }
    if (!this._canPlay('defeat', 140)) return;
    this._tone({ freq: this._jitter(210, 0.07), endFreq: 74, dur: 0.085, type: 'sine', gain: 0.065, attack: 0.004, pan });
  }

  // Distinct RPG Elemental Magic Impacts for all 8 Schools + Signature Ultimates!
  elementHit(school, isUlt = false, pan = 0) {
    const key = isUlt ? `ult_${school}` : `hit_${school}`;
    if (!this._canPlay(key, isUlt ? 90 : 115)) return;
    const v = isUlt ? 1.38 : 1.0;

    if (school === 'fire' || school === 'dragon') {
      // Fireball punch + warm low ember thump
      this._thump({ freq: this._jitter(isUlt ? 150 : 195, 0.06), endFreq: isUlt ? 36 : 52, dur: isUlt ? 0.26 : 0.13, gain: 0.135 * v, pan, echo: isUlt });
      this._tone({ freq: this._jitter(340, 0.06), endFreq: 105, dur: isUlt ? 0.24 : 0.12, type: 'sawtooth', gain: 0.045 * v, lpFreq: 680, pan });
      if (isUlt) this._warmRumble({ dur: 0.28, gain: 0.12, lpStart: 520, lpEnd: 110, pan, echo: true });
    } else if (school === 'lightning') {
      // Snappy FM/zig-zag electric arc zap + thunder punch on Ultimate
      const f = this._jitter(1480, 0.08);
      this._tone({ freq: f, midFreq: 420, endFreq: 960, dur: 0.065, type: 'sawtooth', gain: 0.048 * v, attack: 0.002, lpFreq: 2900, pan });
      this._tone({ freq: f * 0.65, endFreq: 185, dur: 0.075, type: 'triangle', gain: 0.052 * v, attack: 0.002, pan });
      if (isUlt) {
        this._thump({ freq: 118, endFreq: 32, dur: 0.30, gain: 0.19, delay: 0.02, pan, echo: true });
        this._warmRumble({ dur: 0.30, gain: 0.12, delay: 0.03, lpStart: 420, lpEnd: 90, pan, echo: true });
      }
    } else if (school === 'ice') {
      // Pure crystalline frost bell harmonics
      const f = this._jitter(1567.98, 0.05);
      this._tone({ freq: f, endFreq: f * 1.25, dur: isUlt ? 0.18 : 0.095, type: 'sine', gain: 0.048 * v, attack: 0.002, pan, echo: isUlt });
      this._tone({ freq: f * 1.498, endFreq: f * 1.12, dur: isUlt ? 0.22 : 0.11, type: 'triangle', gain: 0.036 * v, delay: 0.02, attack: 0.002, lpFreq: 3800, pan, echo: isUlt });
      if (isUlt) this._thump({ freq: 135, endFreq: 46, dur: 0.20, gain: 0.13, pan });
    } else if (school === 'water') {
      // Liquid tidal droplet sweep
      const f = this._jitter(330, 0.06);
      this._tone({ freq: f, endFreq: f * 2.35, dur: isUlt ? 0.17 : 0.095, type: 'sine', gain: 0.055 * v, attack: 0.005, pan, echo: isUlt });
      this._tone({ freq: f * 1.5, endFreq: f * 2.9, dur: isUlt ? 0.14 : 0.08, type: 'sine', gain: 0.032 * v, delay: 0.022, attack: 0.005, pan });
      if (isUlt) this._thump({ freq: 122, endFreq: 44, dur: 0.22, gain: 0.13, pan });
    } else if (school === 'fighter') {
      // Heavy rock/steel warhammer slam + anvil overtone
      this._thump({ freq: this._jitter(152, 0.06), endFreq: isUlt ? 32 : 42, dur: isUlt ? 0.28 : 0.14, gain: 0.15 * v, pan, echo: isUlt });
      this._tone({ freq: this._jitter(690, 0.05), endFreq: 440, dur: 0.075, type: 'triangle', gain: 0.042 * v, attack: 0.002, pan });
    } else if (school === 'psychic') {
      // Mystical dual-chorus void pulse
      const f = this._jitter(311.13, 0.05);
      this._tone({ freq: f, endFreq: f * 0.56, dur: isUlt ? 0.30 : 0.15, type: 'sine', gain: 0.058 * v, attack: 0.012, pan, echo: true });
      this._tone({ freq: f * 1.018, endFreq: f * 0.58, dur: isUlt ? 0.28 : 0.14, type: 'triangle', gain: 0.038 * v, attack: 0.014, lpFreq: 1400, pan, echo: true });
    } else if (school === 'poison') {
      // Alchemical venom bubble pop
      const f = this._jitter(280, 0.07);
      this._tone({ freq: f, midFreq: f * 1.85, endFreq: f * 0.78, dur: isUlt ? 0.18 : 0.10, type: 'sine', gain: 0.054 * v, attack: 0.004, pan });
    } else if (school === 'grass') {
      // Snappy razor-vine whip
      const f = this._jitter(660, 0.06);
      this._tone({ freq: f, endFreq: 220, dur: isUlt ? 0.13 : 0.075, type: 'triangle', gain: 0.052 * v, attack: 0.002, lpFreq: 2200, pan });
      this._thump({ freq: 175, endFreq: 62, dur: 0.08, gain: 0.08 * v, pan });
    } else {
      this.meleeSlash(isUlt, pan);
    }
  }

  // Triumphant Wave Victory Fanfare (D4 - F#4 - A4 - D5)
  victoryFanfare() {
    if (!this._canPlay('victory', 500, true)) return;
    const fanfare = [
      { f: 440.0,   d: 0.00, len: 0.18 },
      { f: 587.33,  d: 0.12, len: 0.20 },
      { f: 739.99,  d: 0.24, len: 0.22 },
      { f: 880.0,   d: 0.36, len: 0.52 },
      { f: 1174.66, d: 0.38, len: 0.58 },
    ];
    this._thump({ freq: 112, endFreq: 40, dur: 0.32, gain: 0.18, delay: 0.36, echo: true });
    for (const n of fanfare) {
      this._tone({ freq: n.f, dur: n.len, type: 'triangle', gain: 0.085, delay: n.d, attack: 0.012, lpFreq: 3000, echo: true, essential: true });
    }
  }

  // Solemn Sanctuary Defeat Bell Toll
  defeatToll() {
    if (!this._canPlay('defeat_toll', 500, true)) return;
    this._thump({ freq: 84, endFreq: 28, dur: 0.50, gain: 0.20, echo: true });
    this._tone({ freq: 220.0, endFreq: 214.0, dur: 0.60, type: 'triangle', gain: 0.078, delay: 0.06, lpFreq: 950, echo: true, essential: true });
    this._tone({ freq: 146.83, endFreq: 142.0, dur: 0.78, type: 'sine', gain: 0.085, delay: 0.24, echo: true, essential: true });
  }
}

export const sfx = new SoundEngine();
