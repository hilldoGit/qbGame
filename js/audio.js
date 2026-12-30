(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.announcerMuted = false;
      this.crowdMuted = false;
      this.isUserHome = true;
      this.isNeutralSite = false;
      this._clipBuffers = Object.create(null);
      this._clipPromises = Object.create(null);
      this._missingClips = Object.create(null);
      this._activeAnnouncerSource = null;
      this._announcerTimer = null;
      this._preloadedClips = false;
      this._crowdBus = null;
      this._ambientNode = null;
      this._ambientGain = null;
      this._ambientHiFilter = null;
      this._ambientLfo = null;
      this._ambientLevel = 0;
      this._savedAmbientLevel = 0;
      this._stopGen = 0;
      this._activeCrowdSources = new Set();
      this._pageHidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;
      this._suspendedByVisibility = false;
      try {
        this.muted = global.localStorage.getItem('qbGame.sfxMuted') === 'true';
        this.announcerMuted = global.localStorage.getItem('qbGame.announcerMuted') === 'true';
        this.crowdMuted = global.localStorage.getItem('qbGame.crowdMuted') === 'true';
      } catch (_e) {
        this.muted = false;
        this.announcerMuted = false;
        this.crowdMuted = false;
      }
      this._bindVisibilityHandlers();
    }

    _isPageHidden() {
      return Boolean(
        this._pageHidden ||
          (typeof document !== 'undefined' &&
            (document.hidden || document.visibilityState === 'hidden'))
      );
    }

    _bindVisibilityHandlers() {
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden || document.visibilityState === 'hidden') {
            this._handlePageHidden();
          } else {
            this._handlePageVisible();
          }
        });
        document.addEventListener('freeze', () => this._handlePageHidden());
        document.addEventListener('resume', () => this._handlePageVisible());
      }
      if (typeof global.addEventListener === 'function') {
        global.addEventListener('pagehide', () => this._handlePageHidden());
        global.addEventListener('pageshow', () => this._handlePageVisible());
      }
    }

    _handlePageHidden() {
      this._pageHidden = true;
      if (this._ambientLevel > 0.01) {
        this._savedAmbientLevel = this._ambientLevel;
      }
      // Immediately silence the looping ambient crowd bed so mobile tabs never leak audio
      this.stopAmbientCrowd(true);
      if (this.ctx && this.ctx.state === 'running') {
        this._suspendedByVisibility = true;
        try {
          this.ctx.suspend().catch(() => {});
        } catch (_e) {
          // Ignore suspend errors
        }
      }
    }

    _handlePageVisible() {
      if (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')) {
        return;
      }
      this._pageHidden = false;
      if (this._suspendedByVisibility) {
        this._suspendedByVisibility = false;
        if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
          try {
            this.ctx.resume().catch(() => {});
          } catch (_e) {
            // Ignore resume errors
          }
        }
      }
      const restoreLevel = this._savedAmbientLevel;
      this._savedAmbientLevel = 0;
      if (restoreLevel > 0.01 && !this.muted && !this.crowdMuted) {
        this.updateAmbientTension(restoreLevel);
      }
    }

    _preloadStaticClips() {
      if (this._preloadedClips || typeof global.fetch !== 'function') return;
      this._preloadedClips = true;
      const names = [
        'hike',
        'audible',
        'down_1_home',
        'down_2_home',
        'down_3_home',
        'down_4_home',
        'first_and_goal_home',
        'two_pt_home',
        'touchdown_home',
        'fg_good_home',
        'fg_miss_home',
        'down_1_neutral',
        'down_2_neutral',
        'down_3_neutral',
        'down_4_neutral',
        'first_and_goal_neutral',
        'two_pt_neutral',
        'touchdown_neutral',
        'fg_good_neutral',
        'fg_miss_neutral',
        'interception',
        'fumble',
        'sack',
        'turnover_downs',
        'two_min_warning',
        'timeout',
        'overtime',
        'fg_doink',
        'touchback',
        'two_pt_good',
        'two_pt_fail',
        'crowd_cheer',
        'crowd_boo',
      ];
      names.forEach((name) => {
        this._loadClip(name);
      });
    }

    _loadClip(name) {
      if (this._clipBuffers[name]) return Promise.resolve(this._clipBuffers[name]);
      if (this._missingClips[name]) return Promise.resolve(null);
      if (this._clipPromises[name]) return this._clipPromises[name];
      const ctx = this._ensureContext();
      if (!ctx || typeof global.fetch !== 'function') return Promise.resolve(null);

      const candidates = name.startsWith('crowd_')
        ? [`audio/${name}.mp3`, `audio/${name}.wav`]
        : [`audio/${name}.wav`, `audio/${name}.mp3`];

      const promise = (async () => {
        for (const url of candidates) {
          try {
            const res = await global.fetch(url);
            if (!res.ok) continue;
            const arr = await res.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr);
            this._clipBuffers[name] = decoded;
            return decoded;
          } catch (_e) {
            // Try next extension
          }
        }
        this._missingClips[name] = true;
        return null;
      })();

      this._clipPromises[name] = promise;
      return promise;
    }

    setStadiumContext({ isUserHome = true, isNeutralSite = false } = {}) {
      this.isUserHome = Boolean(isUserHome);
      this.isNeutralSite = Boolean(isNeutralSite);
    }

    _getCrowdPolarity() {
      if (this.isNeutralSite) return 'neutral';
      return this.isUserHome ? 'home' : 'away';
    }

    _getCrowdBus(ctx) {
      if (!ctx) return null;
      if (!this._crowdBus) {
        this._crowdBus = ctx.createGain();
        this._crowdBus.gain.setValueAtTime(1.0, ctx.currentTime);
        this._crowdBus.connect(ctx.destination);
      }
      return this._crowdBus;
    }

    _duckCrowd(duck) {
      if (!this.ctx || !this._crowdBus) return;
      const now = this.ctx.currentTime;
      try {
        this._crowdBus.gain.cancelScheduledValues(now);
        this._crowdBus.gain.setTargetAtTime(duck ? 0.36 : 1.0, now, duck ? 0.045 : 0.16);
      } catch (_e) {
        // Ignore AudioParam errors
      }
    }

    stopAnnouncer() {
      if (this._announcerTimer) {
        clearTimeout(this._announcerTimer);
        this._announcerTimer = null;
      }
      if (this._activeAnnouncerSource) {
        try {
          this._activeAnnouncerSource.stop();
        } catch (_e) {
          // Already stopped
        }
        this._activeAnnouncerSource = null;
      }
      this._duckCrowd(false);
    }

    _ensureContext() {
      if (this.muted || this._isPageHidden()) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this._preloadedClips) {
        this._preloadStaticClips();
      }
      return this.ctx;
    }

    _trackCrowdSource(node) {
      if (!node) return;
      this._activeCrowdSources.add(node);
      const prevOnEnded = node.onended;
      node.onended = () => {
        this._activeCrowdSources.delete(node);
        if (typeof prevOnEnded === 'function') prevOnEnded();
      };
    }

    stopCrowdEffects() {
      this._savedAmbientLevel = 0;
      this.stopAmbientCrowd(true);
      if (this._activeCrowdSources && this._activeCrowdSources.size > 0) {
        const sources = Array.from(this._activeCrowdSources);
        this._activeCrowdSources.clear();
        for (const src of sources) {
          try { src.stop(); } catch (_e) {}
          try { src.disconnect(); } catch (_e) {}
        }
      }
      if (this._crowdBus) {
        const oldBus = this._crowdBus;
        this._crowdBus = null;
        try {
          if (this.ctx) {
            const now = this.ctx.currentTime;
            oldBus.gain.cancelScheduledValues(now);
            oldBus.gain.setValueAtTime(0.0001, now);
          }
          oldBus.disconnect();
        } catch (_e) {}
      }
    }

    stopAll() {
      this._stopGen += 1;
      this.stopAnnouncer();
      this.stopCrowdEffects();
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.muted) {
        this.stopAll();
      }
      try {
        global.localStorage.setItem('qbGame.sfxMuted', this.muted ? 'true' : 'false');
      } catch (_e) {
        // Ignore storage errors
      }
      return this.muted;
    }

    setAnnouncerMuted(muted) {
      this.announcerMuted = Boolean(muted);
      if (this.announcerMuted) {
        this.stopAnnouncer();
      }
      try {
        global.localStorage.setItem(
          'qbGame.announcerMuted',
          this.announcerMuted ? 'true' : 'false'
        );
      } catch (_e) {
        // Ignore storage errors
      }
      return this.announcerMuted;
    }

    toggleAnnouncerMute() {
      return this.setAnnouncerMuted(!this.announcerMuted);
    }

    setCrowdMuted(muted) {
      this.crowdMuted = Boolean(muted);
      if (this.crowdMuted) {
        this.stopCrowdEffects();
      }
      try {
        global.localStorage.setItem('qbGame.crowdMuted', this.crowdMuted ? 'true' : 'false');
      } catch (_e) {
        // Ignore storage errors
      }
      return this.crowdMuted;
    }

    toggleCrowdMute() {
      return this.setCrowdMuted(!this.crowdMuted);
    }

    playPumpFake() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.06);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    _playWhistleBlast(ctx, startTime, duration, volume = 0.11) {
      // Classic referee pea-whistle: dual close high tones + ~36Hz pea trill FM/AM + breath air
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, startTime);
      master.gain.linearRampToValueAtTime(volume, startTime + 0.016);
      master.gain.setValueAtTime(volume * 0.92, startTime + Math.max(0.025, duration - 0.04));
      master.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      master.connect(ctx.destination);

      // Pea trill LFO (~36Hz pitch + subtle amplitude wobble)
      const peaLfo = ctx.createOscillator();
      const peaFmGain = ctx.createGain();
      const peaAmGain = ctx.createGain();
      peaLfo.type = 'sine';
      peaLfo.frequency.setValueAtTime(35 + Math.random() * 4, startTime);
      peaFmGain.gain.setValueAtTime(68, startTime);
      peaAmGain.gain.setValueAtTime(volume * 0.22, startTime);
      peaLfo.connect(peaFmGain);
      peaLfo.connect(peaAmGain);
      peaAmGain.connect(master.gain);
      peaLfo.start(startTime);
      peaLfo.stop(startTime + duration + 0.02);

      // Dual whistle chamber partials (~2740 Hz & ~2910 Hz)
      const jitter = 0.985 + Math.random() * 0.03;
      [2740 * jitter, 2915 * jitter].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        peaFmGain.connect(osc.frequency);
        og.gain.setValueAtTime(idx === 0 ? 0.65 : 0.45, startTime);
        osc.connect(og);
        og.connect(master);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.02);
      });

      // Soft breathy air hiss around the whistle band
      this._playNoiseBurst(
        ctx,
        startTime,
        duration,
        'bandpass',
        2850,
        2700,
        volume * 0.26,
        3.5
      );
    }

    playWhistle(style = 'short', delaySec = 0) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const base = ctx.currentTime + Math.max(0, delaySec);
      if (style === 'double') {
        this._playWhistleBlast(ctx, base, 0.19, 0.105);
        this._playWhistleBlast(ctx, base + 0.25, 0.34, 0.115);
      } else {
        this._playWhistleBlast(ctx, base, 0.26, 0.1);
      }
    }

    playAudible(useVoice = false) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      if (useVoice) {
        const buf = this._clipBuffers.audible;
        if (buf) {
          this.stopAnnouncer();
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.playbackRate.setValueAtTime(0.975 + Math.random() * 0.05, now);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.92, now);
          src.connect(gain);
          gain.connect(ctx.destination);
          src.start(now);
          return;
        }
        this._loadClip('audible');
      }

      [392.0, 523.25].forEach((freq, idx) => {
        const t = now + idx * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.1);
      });
    }

    playHike() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const buf = this._clipBuffers.hike;
      if (!buf) {
        this._loadClip('hike');
        return;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.setValueAtTime(0.97 + Math.random() * 0.06, ctx.currentTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.95, ctx.currentTime);
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(ctx.currentTime);
    }

    playSnap(isBlitz, includeHike = true) {
      this.stopAnnouncer();
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const hasHikeClip = Boolean(includeHike && this._clipBuffers.hike);
      if (includeHike) {
        this.playHike();
      }

      // Crisp low leather thump on snap
      const thumpAt = hasHikeClip ? now + 0.08 : now;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, thumpAt);
      osc.frequency.exponentialRampToValueAtTime(52, thumpAt + 0.09);

      gain.gain.setValueAtTime(0.24, thumpAt);
      gain.gain.exponentialRampToValueAtTime(0.001, thumpAt + 0.11);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(thumpAt);
      osc.stop(thumpAt + 0.12);

      // Sharp double-pulse alert on BLITZ!!
      if (isBlitz) {
        [0.08, 0.2].forEach((offset) => {
          const bOsc = ctx.createOscillator();
          const bGain = ctx.createGain();
          bOsc.type = 'sawtooth';
          bOsc.frequency.setValueAtTime(520, now + offset);
          bOsc.frequency.exponentialRampToValueAtTime(340, now + offset + 0.08);

          bGain.gain.setValueAtTime(0.11, now + offset);
          bGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.09);

          bOsc.connect(bGain);
          bGain.connect(ctx.destination);
          bOsc.start(now + offset);
          bOsc.stop(now + offset + 0.1);
        });
      }
    }

    playTick(isUrgent) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isUrgent ? 740 : 480, now);

      gain.gain.setValueAtTime(isUrgent ? 0.09 : 0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    }

    playThrow(loftAmount) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Bullet = higher crisp snap-whoosh, Lob = softer deeper arc whoosh
      const startFreq = 420 - loftAmount * 140;
      const endFreq = 160 + loftAmount * 120;
      const dur = 0.11 + loftAmount * 0.07;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    }

    playComplete(points) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Pitch scales up cleanly for big plays (800+ pts gets an extra high shimmer)
      const base = points >= 850 ? 587.33 : 493.88; // D5 or B4
      const notes = points >= 850 ? [base, base * 1.25, base * 1.5] : [base, base * 1.25];

      notes.forEach((freq, i) => {
        const t = now + i * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }

    playTouchdown() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Celebratory 4-note major arpeggio fanfare
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
      notes.forEach((freq, i) => {
        const t = now + i * 0.08;
        const dur = i === notes.length - 1 ? 0.42 : 0.20;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    }

    playIncomplete() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.14);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    playNegative(isInterception) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const freqs = isInterception ? [240, 165] : [180, 120];
      freqs.forEach((f, idx) => {
        const t = now + idx * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.78, t + 0.16);

        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.19);
      });
    }

    playLaserExplosion() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // 1. Sharp sci-fi laser zap (high-to-low sawtooth sweep)
      const zapOsc = ctx.createOscillator();
      const zapGain = ctx.createGain();
      zapOsc.type = 'sawtooth';
      zapOsc.frequency.setValueAtTime(1650, now);
      zapOsc.frequency.exponentialRampToValueAtTime(210, now + 0.16);

      zapGain.gain.setValueAtTime(0.18, now);
      zapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      zapOsc.connect(zapGain);
      zapGain.connect(ctx.destination);
      zapOsc.start(now);
      zapOsc.stop(now + 0.18);

      // 2. Ball explosion: filtered white noise burst
      const expStart = now + 0.03;
      const expDur = 0.52;
      const sampleCount = Math.floor(ctx.sampleRate * expDur);
      const noiseBuf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sampleCount, 1.35);
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, expStart);
      filter.frequency.exponentialRampToValueAtTime(140, expStart + expDur);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.32, expStart);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, expStart + expDur);

      noiseSrc.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noiseSrc.start(expStart);
      noiseSrc.stop(expStart + expDur + 0.02);

      // 3. Sub-bass boom punch
      const boomOsc = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boomOsc.type = 'sine';
      boomOsc.frequency.setValueAtTime(120, expStart);
      boomOsc.frequency.exponentialRampToValueAtTime(28, expStart + 0.38);

      boomGain.gain.setValueAtTime(0.32, expStart);
      boomGain.gain.exponentialRampToValueAtTime(0.001, expStart + 0.40);

      boomOsc.connect(boomGain);
      boomGain.connect(ctx.destination);
      boomOsc.start(expStart);
      boomOsc.stop(expStart + 0.42);
    }

    _playNoiseBurst(ctx, startTime, duration, filterType, freqStart, freqEnd, gainPeak, q = 1.5) {
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        const env = Math.sin((Math.PI * i) / sampleCount);
        data[i] = (Math.random() * 2 - 1) * env;
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.Q.setValueAtTime(q, startTime);
      filter.frequency.setValueAtTime(freqStart, startTime);
      if (freqEnd !== freqStart) {
        filter.frequency.exponentialRampToValueAtTime(freqEnd, startTime + duration);
      }

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.015, duration * 0.3));
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(startTime);
      src.stop(startTime + duration + 0.015);
    }

    _playFormantVoice(ctx, startTime, duration, pitchStart, pitchEnd, formants, volume = 0.22) {
      // Glottal source: pair of slightly detuned sawtooth oscillators for a lively squad-voice feel
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, startTime);
      masterGain.gain.linearRampToValueAtTime(volume, startTime + 0.025);
      masterGain.gain.setValueAtTime(volume * 0.92, startTime + Math.max(0.03, duration * 0.65));
      masterGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      masterGain.connect(ctx.destination);

      const detunes = [-7, 7];
      const sourceBus = ctx.createGain();
      sourceBus.gain.setValueAtTime(0.5, startTime);

      detunes.forEach((cents) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.detune.setValueAtTime(cents, startTime);
        osc.frequency.setValueAtTime(pitchStart, startTime);
        if (pitchEnd !== pitchStart) {
          osc.frequency.exponentialRampToValueAtTime(pitchEnd, startTime + duration * 0.85);
        }
        osc.connect(sourceBus);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.02);
      });

      // Parallel vocal-tract formant bandpass filters (F1, F2, F3)
      formants.forEach(({ fStart, fEnd, q, gain: fGain }) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.setValueAtTime(q || 6, startTime);
        bp.frequency.setValueAtTime(fStart, startTime);
        if (fEnd && fEnd !== fStart) {
          bp.frequency.exponentialRampToValueAtTime(fEnd, startTime + duration * 0.85);
        }
        const g = ctx.createGain();
        g.gain.setValueAtTime(fGain || 1.0, startTime);
        sourceBus.connect(bp);
        bp.connect(g);
        g.connect(masterGain);
      });
    }

    _playCheerChime(ctx, startTime, duration, freq, volume = 0.13) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    }

    playCheerWord(wordId, speedMult = 1.0) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const s = Math.max(0.45, Math.min(1.0, 1 / Math.max(1.0, speedMult)));

      switch (wordId) {
        case 'go': {
          // "GO!" — punchy G plosive + rounded "OH" vowel with upward cheer lift (C5 chime)
          this._playNoiseBurst(ctx, now, 0.032 * s, 'bandpass', 1400, 750, 0.14, 2.0);
          this._playFormantVoice(
            ctx,
            now + 0.02 * s,
            0.29 * s,
            245,
            295,
            [
              { fStart: 500, fEnd: 430, q: 5.5, gain: 1.4 },
              { fStart: 920, fEnd: 780, q: 7.0, gain: 1.0 },
              { fStart: 2450, fEnd: 2350, q: 9.0, gain: 0.35 },
            ],
            0.34
          );
          this._playCheerChime(ctx, now + 0.015 * s, 0.30 * s, 523.25, 0.13);
          break;
        }
        case 'fight': {
          // "FIGHT!" — breathy F fricative + "AI" diphthong + crisp T release (D5 chime)
          this._playNoiseBurst(ctx, now, 0.06 * s, 'highpass', 3400, 4200, 0.11, 1.0);
          this._playFormantVoice(
            ctx,
            now + 0.05 * s,
            0.24 * s,
            295,
            275,
            [
              { fStart: 760, fEnd: 380, q: 5.0, gain: 1.3 },
              { fStart: 1220, fEnd: 2250, q: 6.5, gain: 1.1 },
              { fStart: 2600, fEnd: 2900, q: 9.0, gain: 0.35 },
            ],
            0.30
          );
          this._playNoiseBurst(ctx, now + 0.285 * s, 0.028 * s, 'highpass', 4200, 4800, 0.12, 1.4);
          this._playCheerChime(ctx, now + 0.045 * s, 0.27 * s, 587.33, 0.13);
          break;
        }
        case 'win': {
          // "WIN!" — labial W glide into bright "IH" + resonant N (E5 chime)
          this._playFormantVoice(
            ctx,
            now,
            0.31 * s,
            265,
            345,
            [
              { fStart: 320, fEnd: 430, q: 5.5, gain: 1.35 },
              { fStart: 680, fEnd: 2050, q: 6.5, gain: 1.15 },
              { fStart: 2400, fEnd: 2700, q: 9.0, gain: 0.35 },
            ],
            0.32
          );
          this._playCheerChime(ctx, now + 0.01 * s, 0.31 * s, 659.25, 0.13);
          break;
        }
        case 'team': {
          // "TEAM!" — sharp T burst + bright high "EE" vowel + warm M tail (G5 chime)
          this._playNoiseBurst(ctx, now, 0.03 * s, 'bandpass', 4200, 3200, 0.15, 1.8);
          this._playFormantVoice(
            ctx,
            now + 0.025 * s,
            0.30 * s,
            330,
            375,
            [
              { fStart: 310, fEnd: 280, q: 6.0, gain: 1.2 },
              { fStart: 2350, fEnd: 2150, q: 7.5, gain: 1.2 },
              { fStart: 3050, fEnd: 2850, q: 9.0, gain: 0.4 },
            ],
            0.30
          );
          this._playCheerChime(ctx, now + 0.02 * s, 0.30 * s, 783.99, 0.13);
          break;
        }
        case 'score': {
          // "SCORE!" — S hiss + K pop + bold open "OR" vowel with R dip (A5 chime)
          this._playNoiseBurst(ctx, now, 0.068 * s, 'highpass', 5200, 6200, 0.11, 1.2);
          this._playNoiseBurst(ctx, now + 0.065 * s, 0.024 * s, 'bandpass', 1800, 1100, 0.14, 2.2);
          this._playFormantVoice(
            ctx,
            now + 0.082 * s,
            0.30 * s,
            305,
            365,
            [
              { fStart: 560, fEnd: 460, q: 5.5, gain: 1.4 },
              { fStart: 940, fEnd: 1180, q: 6.5, gain: 1.05 },
              { fStart: 2350, fEnd: 1620, q: 8.0, gain: 0.5 },
            ],
            0.34
          );
          this._playCheerChime(ctx, now + 0.075 * s, 0.31 * s, 880.0, 0.13);
          break;
        }
        default:
          this._playCheerChime(ctx, now, 0.24 * s, 523.25, 0.14);
      }
    }

    playCheerRoundClear() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Crisp 3-note upbeat stadium pep chime + quick clap bursts
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        this._playCheerChime(ctx, now + i * 0.065, 0.22, freq, 0.13);
      });
      this._playNoiseBurst(ctx, now + 0.03, 0.055, 'bandpass', 1500, 1100, 0.09, 1.2);
      this._playNoiseBurst(ctx, now + 0.14, 0.065, 'bandpass', 1650, 1200, 0.10, 1.2);
    }

    playCheerWrong() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // 1. Short wrong buzzer
      [195, 146.83].forEach((freq, i) => {
        const t = now + i * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.88, t + 0.16);

        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.19);
      });

      // 2. Disappointed squad "AWWWW..." descending formant groan
      this._playFormantVoice(
        ctx,
        now + 0.19,
        0.58,
        290,
        185,
        [
          { fStart: 640, fEnd: 480, q: 5.0, gain: 1.3 },
          { fStart: 980, fEnd: 740, q: 6.0, gain: 1.0 },
          { fStart: 2450, fEnd: 2150, q: 8.5, gain: 0.3 },
        ],
        0.28
      );
    }

    playFgLock(quality = 1.0) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freq = 460 + Math.max(0, Math.min(1, quality)) * 320;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.06);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    }

    playFgKick(contactQuality = 1.0) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const q = Math.max(0, Math.min(1, contactQuality));

      // Deep leather boot thump
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140 + q * 55, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);

      gain.gain.setValueAtTime(0.24 + q * 0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);

      // Crisp slap transient for clean contact
      this._playNoiseBurst(
        ctx,
        now,
        0.055,
        'bandpass',
        900 + q * 950,
        420,
        0.12 + q * 0.12,
        1.4
      );
    }

    playFgDoink() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Hollow metallic upright clang (inharmonic partials)
      const freqs = [312, 685, 1140];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.42);

        gain.gain.setValueAtTime(idx === 0 ? 0.22 : 0.11 / idx, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.47);
      });
    }

    playFgGood(isRecord = false) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = isRecord
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : [523.25, 659.25, 783.99, 1046.5];

      notes.forEach((freq, i) => {
        const t = now + i * 0.07;
        const dur = i === notes.length - 1 ? 0.36 : 0.18;
        this._playCheerChime(ctx, t, dur, freq, 0.15);
      });
    }

    playFgMiss() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      [220, 174.61].forEach((freq, i) => {
        const t = now + i * 0.12;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.85, t + 0.18);

        gain.gain.setValueAtTime(0.1, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.22);
      });
    }

    // =========================================================================
    // STADIUM CROWD NOISE (CHEERS & BOOS) + STADIUM PA ANNOUNCER
    // =========================================================================

    _createPinkNoiseBuffer(ctx, duration) {
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < sampleCount; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
      return buf;
    }

    _playCrowdClip(clipName, dur, peakVol) {
      if (this.muted || this.crowdMuted) return false;
      const ctx = this._ensureContext();
      if (!ctx) return false;
      const buf = this._clipBuffers[clipName];
      if (!buf) {
        this._loadClip(clipName);
        return false;
      }
      const crowdBus = this._getCrowdBus(ctx);
      const now = ctx.currentTime;
      const clipDur = Math.min(dur, buf.duration);
      const maxOffset = Math.max(0, buf.duration - clipDur - 0.5);
      const offset = maxOffset > 1 ? Math.min(2.0, maxOffset * 0.25) + Math.random() * Math.min(4, maxOffset * 0.5) : 0;

      const src = ctx.createBufferSource();
      src.buffer = buf;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peakVol, now + 0.18);
      gain.gain.setValueAtTime(peakVol * 0.9, now + Math.max(0.25, clipDur - 0.55));
      gain.gain.exponentialRampToValueAtTime(0.001, now + clipDur);

      src.connect(gain);
      gain.connect(crowdBus);
      this._trackCrowdSource(src);
      src.start(now, offset, clipDur + 0.05);
      return true;
    }

    playCrowdCheer(intensity = 'medium') {
      if (this.muted || this.crowdMuted) return;
      const ctx = this._ensureContext();
      if (!ctx) return;

      const cfg =
        intensity === 'big'
          ? { dur: 2.6, vol: 0.72, synthVol: 0.28, claps: 8, peakAt: 0.24, holdTo: 1.35 }
          : intensity === 'small'
          ? { dur: 1.25, vol: 0.42, synthVol: 0.16, claps: 3, peakAt: 0.16, holdTo: 0.52 }
          : { dur: 1.85, vol: 0.58, synthVol: 0.22, claps: 5, peakAt: 0.2, holdTo: 0.88 };

      if (this._playCrowdClip('crowd_cheer', cfg.dur, cfg.vol)) {
        return;
      }

      const crowdBus = this._getCrowdBus(ctx);
      const now = ctx.currentTime;
      const pinkBuf = this._createPinkNoiseBuffer(ctx, cfg.dur + 0.05);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, now);
      master.gain.linearRampToValueAtTime(cfg.synthVol, now + cfg.peakAt);
      master.gain.setValueAtTime(cfg.synthVol * 0.9, now + cfg.holdTo);
      master.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur);
      master.connect(crowdBus);

      // Layer 1: Deep stadium rumble
      const lowSrc = ctx.createBufferSource();
      lowSrc.buffer = pinkBuf;
      const lowBp = ctx.createBiquadFilter();
      lowBp.type = 'bandpass';
      lowBp.Q.setValueAtTime(0.9, now);
      lowBp.frequency.setValueAtTime(280, now);
      lowBp.frequency.exponentialRampToValueAtTime(360, now + cfg.holdTo);
      lowSrc.connect(lowBp);
      lowBp.connect(master);
      this._trackCrowdSource(lowSrc);
      lowSrc.start(now);
      lowSrc.stop(now + cfg.dur + 0.03);

      // Layer 2: Soft stadium roar wash
      const midSrc = ctx.createBufferSource();
      midSrc.buffer = pinkBuf;
      const midBp = ctx.createBiquadFilter();
      midBp.type = 'bandpass';
      midBp.Q.setValueAtTime(1.1, now);
      midBp.frequency.setValueAtTime(900, now);
      midBp.frequency.exponentialRampToValueAtTime(1250, now + cfg.peakAt + 0.3);
      midSrc.connect(midBp);
      midBp.connect(master);
      this._trackCrowdSource(midSrc);
      midSrc.start(now);
      midSrc.stop(now + cfg.dur + 0.03);

      // Staggered applause claps
      for (let i = 0; i < cfg.claps; i++) {
        const t = now + 0.08 + i * ((cfg.dur * 0.58) / Math.max(1, cfg.claps)) + Math.random() * 0.03;
        this._playNoiseBurst(
          ctx,
          t,
          0.042 + Math.random() * 0.02,
          'bandpass',
          1550 + Math.random() * 650,
          1100,
          0.065 * (intensity === 'big' ? 1.25 : 0.9),
          1.4
        );
      }
    }

    playCrowdBoo(intensity = 'medium') {
      if (this.muted || this.crowdMuted) return;
      const ctx = this._ensureContext();
      if (!ctx) return;

      const cfg =
        intensity === 'big'
          ? { dur: 2.15, vol: 0.65, synthVol: 0.22, peakAt: 0.18, holdTo: 1.05 }
          : intensity === 'small'
          ? { dur: 1.05, vol: 0.38, synthVol: 0.14, peakAt: 0.12, holdTo: 0.42 }
          : { dur: 1.6, vol: 0.52, synthVol: 0.18, peakAt: 0.16, holdTo: 0.72 };

      if (this._playCrowdClip('crowd_boo', cfg.dur, cfg.vol)) {
        return;
      }

      // Clean low-mid falling crowd murmur fallback (no synthetic formant voices)
      const crowdBus = this._getCrowdBus(ctx);
      const now = ctx.currentTime;
      const pinkBuf = this._createPinkNoiseBuffer(ctx, cfg.dur + 0.05);
      const noiseMaster = ctx.createGain();
      noiseMaster.gain.setValueAtTime(0.001, now);
      noiseMaster.gain.linearRampToValueAtTime(cfg.synthVol, now + cfg.peakAt);
      noiseMaster.gain.setValueAtTime(cfg.synthVol * 0.85, now + cfg.holdTo);
      noiseMaster.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur);
      noiseMaster.connect(crowdBus);

      const nSrc = ctx.createBufferSource();
      nSrc.buffer = pinkBuf;
      const nBp = ctx.createBiquadFilter();
      nBp.type = 'bandpass';
      nBp.Q.setValueAtTime(1.5, now);
      nBp.frequency.setValueAtTime(420, now);
      nBp.frequency.exponentialRampToValueAtTime(240, now + cfg.dur);
      nSrc.connect(nBp);
      nBp.connect(noiseMaster);
      this._trackCrowdSource(nSrc);
      nSrc.start(now);
      nSrc.stop(now + cfg.dur + 0.03);
    }

    updateAmbientTension(level = 0) {
      const clamped = Math.max(0, Math.min(1, Number(level) || 0));
      if (this._isPageHidden()) {
        this._savedAmbientLevel = clamped > 0.01 ? clamped : 0;
        this.stopAmbientCrowd(true);
        return;
      }
      this._ambientLevel = clamped;
      if (this.muted || this.crowdMuted || clamped <= 0.01) {
        this._savedAmbientLevel = 0;
        this.stopAmbientCrowd();
        return;
      }
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      if (!this._ambientNode) {
        const crowdBus = this._getCrowdBus(ctx);
        const loopBuf = this._createPinkNoiseBuffer(ctx, 4.0);
        const src = ctx.createBufferSource();
        src.buffer = loopBuf;
        src.loop = true;

        const lowBp = ctx.createBiquadFilter();
        lowBp.type = 'bandpass';
        lowBp.frequency.setValueAtTime(340, now);
        lowBp.Q.setValueAtTime(0.8, now);

        const hiBp = ctx.createBiquadFilter();
        hiBp.type = 'bandpass';
        hiBp.frequency.setValueAtTime(680 + clamped * 440, now);
        hiBp.Q.setValueAtTime(1.2, now);

        const ambGain = ctx.createGain();
        ambGain.gain.setValueAtTime(0.001, now);

        // Slow organic breathing LFO
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.32, now);
        lfoGain.gain.setValueAtTime(0.012, now);
        lfo.connect(lfoGain);
        lfoGain.connect(ambGain.gain);
        lfo.start(now);

        src.connect(lowBp);
        src.connect(hiBp);
        lowBp.connect(ambGain);
        hiBp.connect(ambGain);
        ambGain.connect(crowdBus);
        src.start(now);

        this._ambientNode = src;
        this._ambientGain = ambGain;
        this._ambientHiFilter = hiBp;
        this._ambientLfo = lfo;
      }

      const targetVol = 0.025 + clamped * 0.085;
      try {
        this._ambientGain.gain.setTargetAtTime(targetVol, now, 0.35);
        this._ambientHiFilter.frequency.setTargetAtTime(650 + clamped * 480, now, 0.4);
      } catch (_e) {
        // Ignore AudioParam errors
      }
    }

    stopAmbientCrowd(immediate = false) {
      this._ambientLevel = 0;
      if (!this._ambientNode) return;
      const src = this._ambientNode;
      const gain = this._ambientGain;
      const lfo = this._ambientLfo;
      this._ambientNode = null;
      this._ambientGain = null;
      this._ambientHiFilter = null;
      this._ambientLfo = null;
      try {
        if (lfo) {
          try { lfo.disconnect(); } catch (_e) {}
          try { lfo.stop(); } catch (_e) {}
        }
        if (this.ctx && gain && !immediate) {
          const now = this.ctx.currentTime;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setTargetAtTime(0.0001, now, 0.05);
          setTimeout(() => {
            try { src.stop(); } catch (_e) {}
            try { src.disconnect(); } catch (_e) {}
            try { gain.disconnect(); } catch (_e) {}
          }, 180);
        } else {
          if (this.ctx && gain) {
            const now = this.ctx.currentTime;
            gain.gain.cancelScheduledValues(now);
            gain.gain.setValueAtTime(0.0001, now);
            try { gain.disconnect(); } catch (_e) {}
          }
          try { src.stop(); } catch (_e) {}
          try { src.disconnect(); } catch (_e) {}
        }
      } catch (_e) {
        // Already stopped
      }
    }

    _playOrganNote(ctx, dest, startTime, duration, freq, volume = 0.16) {
      const noteGain = ctx.createGain();
      noteGain.gain.setValueAtTime(0.001, startTime);
      noteGain.gain.linearRampToValueAtTime(volume, startTime + 0.016);
      noteGain.gain.setValueAtTime(volume * 0.9, startTime + Math.max(0.03, duration * 0.74));
      noteGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3400, startTime);
      lp.connect(noteGain);
      noteGain.connect(dest);

      // Hammond/stadium organ drawbar harmonics (1x, 2x, 3x, 4x)
      [
        { mult: 1, type: 'triangle', g: 0.62 },
        { mult: 2, type: 'sawtooth', g: 0.24 },
        { mult: 3, type: 'sine', g: 0.22 },
        { mult: 4, type: 'sine', g: 0.12 },
      ].forEach(({ mult, type, g }) => {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq * mult, startTime);
        og.gain.setValueAtTime(g, startTime);
        osc.connect(og);
        og.connect(lp);
        this._trackCrowdSource(osc);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.03);
      });
    }

    playStadiumOrgan(kind = 'charge') {
      if (this.muted || this.crowdMuted) return;
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Route organ directly to destination (bypassing PA crowd-ducking bus) so
      // fanfares remain crisp and audible alongside stadium announcements.
      // Oscillators are still tracked via _trackCrowdSource() for instant mute/stopAll.
      const organOut = ctx.createGain();
      organOut.gain.setValueAtTime(0.95, now);
      organOut.connect(ctx.destination);

      const delay = ctx.createDelay(0.25);
      delay.delayTime.setValueAtTime(0.085, now);
      const wet = ctx.createGain();
      wet.gain.setValueAtTime(0.24, now);
      organOut.connect(delay);
      delay.connect(wet);
      wet.connect(ctx.destination);

      if (kind === 'charge') {
        // Classic 6-note stadium "CHARGE!" fanfare: G4-C5-E5-G5 ... E5-G5!
        const seq = [
          { f: 392.0, t: 0.0, d: 0.14 },
          { f: 523.25, t: 0.14, d: 0.14 },
          { f: 659.25, t: 0.28, d: 0.14 },
          { f: 783.99, t: 0.42, d: 0.28 },
          { f: 659.25, t: 0.74, d: 0.14 },
          { f: 783.99, t: 0.9, d: 0.48 },
        ];
        seq.forEach((n) => this._playOrganNote(ctx, organOut, now + n.t, n.d, n.f, 0.18));
      } else if (kind === 'third_down') {
        // Punchy stadium hype chord sting
        [293.66, 349.23, 440.0].forEach((f) =>
          this._playOrganNote(ctx, organOut, now, 0.22, f, 0.12)
        );
        [329.63, 392.0, 493.88].forEach((f) =>
          this._playOrganNote(ctx, organOut, now + 0.22, 0.38, f, 0.14)
        );
      } else if (kind === 'td_fanfare') {
        // Celebratory bright C-major stadium organ arpeggio + chord (offset after TD chime)
        const base = now + 0.38;
        [
          { f: 523.25, t: 0.0, d: 0.14 },
          { f: 659.25, t: 0.13, d: 0.14 },
          { f: 783.99, t: 0.26, d: 0.14 },
        ].forEach((n) => this._playOrganNote(ctx, organOut, base + n.t, n.d, n.f, 0.15));
        [261.63, 329.63, 392.0, 523.25, 1046.5].forEach((f) =>
          this._playOrganNote(ctx, organOut, base + 0.40, 0.82, f, 0.10)
        );
      }
    }

    playCrowdForPlayerEvent(outcome, intensity = 'medium') {
      const polarity = this._getCrowdPolarity();
      if (outcome === 'good') {
        if (polarity === 'away') {
          this.playCrowdBoo(intensity === 'big' ? 'medium' : 'small');
        } else {
          this.playCrowdCheer(intensity);
        }
      } else {
        if (polarity === 'away') {
          this.playCrowdCheer(intensity);
        } else if (polarity === 'neutral') {
          this.playCrowdBoo(intensity === 'big' ? 'medium' : 'small');
        } else {
          this.playCrowdBoo(intensity);
        }
      }
    }

    playCrowdForOpponentEvent(outcome, intensity = 'medium') {
      const polarity = this._getCrowdPolarity();
      if (outcome === 'good') {
        if (polarity === 'away') {
          this.playCrowdCheer(intensity);
        } else if (polarity === 'neutral') {
          this.playCrowdCheer(intensity === 'big' ? 'medium' : 'small');
        } else {
          this.playCrowdBoo(intensity);
        }
      } else {
        if (polarity === 'away') {
          this.playCrowdBoo(intensity === 'big' ? 'medium' : 'small');
        } else {
          this.playCrowdCheer(intensity);
        }
      }
    }

    _playPaCue(emphatic, down) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Subtle stadium PA mic click
      this._playNoiseBurst(ctx, now, 0.018, 'bandpass', 1800, 900, 0.06, 2.0);

      if (!emphatic) return;

      // Signature stadium hype cue for home team key downs
      if (down === 3) {
        // Classic 3rd-down deep stadium bell / gong resonance
        [196.0, 293.66, 587.33].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, now + 0.02);
          gain.gain.setValueAtTime(idx === 0 ? 0.14 : 0.06 / idx, now + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + 0.02);
          osc.stop(now + 0.68);
        });
      } else if (down === 1 || down === 4) {
        // Crisp two-note PA stadium chime
        const notes = down === 4 ? [329.63, 440.0] : [392.0, 523.25];
        notes.forEach((freq, idx) => {
          const t = now + 0.02 + idx * 0.07;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.08, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.2);
        });
      }
    }

    _playPaBuffer(ctx, buf, emphatic) {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buf;

      // Subtle stadium PA speaker EQ + short slapback stadium echo
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(170, now);

      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.setValueAtTime(2200, now);
      presence.Q.setValueAtTime(1.1, now);
      presence.gain.setValueAtTime(emphatic ? 3.5 : 2.0, now);

      const dryGain = ctx.createGain();
      dryGain.gain.setValueAtTime(emphatic ? 0.92 : 0.78, now);

      const delay = ctx.createDelay(0.25);
      delay.delayTime.setValueAtTime(0.072, now);
      const wetGain = ctx.createGain();
      wetGain.gain.setValueAtTime(0.22, now);

      src.connect(hp);
      hp.connect(presence);
      presence.connect(dryGain);
      dryGain.connect(ctx.destination);

      presence.connect(delay);
      delay.connect(wetGain);
      wetGain.connect(ctx.destination);

      this._activeAnnouncerSource = src;
      this._duckCrowd(true);
      src.onended = () => {
        if (this._activeAnnouncerSource === src) {
          this._activeAnnouncerSource = null;
          this._duckCrowd(false);
        }
      };
      src.start(now);
    }

    announceClip(clipName, { delayMs = 90, emphatic = true } = {}) {
      if (this.muted || this.announcerMuted || !clipName) return;
      this.stopAnnouncer();

      const ctx = this._ensureContext();
      if (!ctx) return;

      const gen = this._stopGen;
      const playClip = (buf) => {
        if (!buf || this.muted || this.announcerMuted || gen !== this._stopGen) return;
        const c = this._ensureContext();
        if (!c) return;
        this._playPaBuffer(c, buf, emphatic);
      };

      const cached = this._clipBuffers[clipName];
      if (cached) {
        if (delayMs > 0) {
          this._announcerTimer = setTimeout(() => {
            this._announcerTimer = null;
            playClip(cached);
          }, delayMs);
        } else {
          playClip(cached);
        }
      } else {
        this._loadClip(clipName).then((buf) => {
          if (buf && !this.muted && !this.announcerMuted) {
            playClip(buf);
          }
        });
      }
    }

    announceEvent(eventType, options = {}) {
      if (this.muted || this.announcerMuted) return;
      this.stopAnnouncer();

      const ctx = this._ensureContext();
      if (!ctx) return;

      const emphatic =
        typeof options.emphatic === 'boolean'
          ? options.emphatic
          : this.isUserHome && !this.isNeutralSite;
      const suffix = emphatic ? 'home' : 'neutral';
      const clipName = `${eventType}_${suffix}`;

      const gen = this._stopGen;
      const playClip = (buf) => {
        if (!buf || this.muted || this.announcerMuted || gen !== this._stopGen) return;
        const c = this._ensureContext();
        if (!c) return;
        this._playPaBuffer(c, buf, emphatic);
      };

      const delayMs = eventType === 'touchdown' ? 180 : 120;
      const cached = this._clipBuffers[clipName];
      if (cached) {
        this._announcerTimer = setTimeout(() => {
          this._announcerTimer = null;
          playClip(cached);
        }, delayMs);
      } else {
        this._loadClip(clipName).then((buf) => {
          if (buf && !this.muted && !this.announcerMuted) {
            playClip(buf);
          }
        });
      }
    }

    announceDown(down, yardsToGo, yardLine = null, options = {}) {
      if (this.muted || this.announcerMuted) return;
      this.stopAnnouncer();

      const ctx = this._ensureContext();
      if (!ctx) return;

      const emphatic =
        typeof options.emphatic === 'boolean'
          ? options.emphatic
          : this.isUserHome && !this.isNeutralSite;
      const isTwoPt = Boolean(options.isTwoPt);
      const d = Math.max(1, Math.min(4, Math.round(down || 1)));
      const isGoal =
        Boolean(options.isGoalToGo) ||
        (yardLine !== null && Math.round(yardLine) + Math.round(yardsToGo || 10) >= 100);
      const suffix = emphatic ? 'home' : 'neutral';
      const clipName = isTwoPt
        ? `two_pt_${suffix}`
        : d === 1 && isGoal
        ? `first_and_goal_${suffix}`
        : `down_${d}_${suffix}`;

      this._playPaCue(emphatic, isTwoPt ? 4 : d);

      const gen = this._stopGen;
      const playClip = (buf) => {
        if (!buf || this.muted || this.announcerMuted || gen !== this._stopGen) return;
        const c = this._ensureContext();
        if (!c) return;
        this._playPaBuffer(c, buf, emphatic);
      };

      const delayMs = emphatic && (d === 1 || d === 3 || d === 4) ? 130 : 40;
      const cached = this._clipBuffers[clipName];
      if (cached) {
        this._announcerTimer = setTimeout(() => {
          this._announcerTimer = null;
          playClip(cached);
        }, delayMs);
      } else {
        this._loadClip(clipName).then((buf) => {
          if (buf && !this.muted && !this.announcerMuted) {
            playClip(buf);
          }
        });
      }
    }
  }

  global.QBAudio = {
    SoundEngine,
  };
})(window);
