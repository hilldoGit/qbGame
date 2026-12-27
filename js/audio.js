(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.isUserHome = true;
      this.isNeutralSite = false;
      this._announcerVoice = null;
      this._speechTimer = null;
      try {
        this.muted = global.localStorage.getItem('qbGame.sfxMuted') === 'true';
      } catch (_e) {
        this.muted = false;
      }
      this._initSpeechVoices();
    }

    _initSpeechVoices() {
      if (!global.speechSynthesis) return;
      const pick = () => {
        try {
          const voices = global.speechSynthesis.getVoices() || [];
          if (!voices.length) return;
          const preferred = [
            /google us english/i,
            /microsoft guy/i,
            /microsoft david/i,
            /microsoft mark/i,
            /microsoft christopher/i,
            /\balex\b/i,
            /\bdaniel\b/i,
            /\baaron\b/i,
          ];
          for (const rx of preferred) {
            const match = voices.find((v) => rx.test(v.name));
            if (match) {
              this._announcerVoice = match;
              return;
            }
          }
          this._announcerVoice =
            voices.find((v) => /^en[-_]US$/i.test(v.lang)) ||
            voices.find((v) => /^en/i.test(v.lang)) ||
            voices[0] ||
            null;
        } catch (_e) {
          this._announcerVoice = null;
        }
      };
      pick();
      try {
        if (typeof global.speechSynthesis.addEventListener === 'function') {
          global.speechSynthesis.addEventListener('voiceschanged', pick);
        } else {
          global.speechSynthesis.onvoiceschanged = pick;
        }
      } catch (_e) {
        // Ignore speechSynthesis event errors
      }
    }

    setStadiumContext({ isUserHome = true, isNeutralSite = false } = {}) {
      this.isUserHome = Boolean(isUserHome);
      this.isNeutralSite = Boolean(isNeutralSite);
    }

    _getCrowdPolarity() {
      if (this.isNeutralSite) return 'neutral';
      return this.isUserHome ? 'home' : 'away';
    }

    stopAnnouncer() {
      if (this._speechTimer) {
        clearTimeout(this._speechTimer);
        this._speechTimer = null;
      }
      if (global.speechSynthesis) {
        try {
          global.speechSynthesis.cancel();
        } catch (_e) {
          // Ignore cancel errors
        }
      }
    }

    _ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.muted) {
        this.stopAnnouncer();
      }
      try {
        global.localStorage.setItem('qbGame.sfxMuted', this.muted ? 'true' : 'false');
      } catch (_e) {
        // Ignore storage errors
      }
      return this.muted;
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

    playAudible() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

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
      const now = ctx.currentTime;

      // 1. Breathy aspirated "H" onset
      this._playNoiseBurst(ctx, now, 0.044, 'bandpass', 1150, 1950, 0.15, 1.5);

      // 2. Gritty male QB "AI" diphthong bark ("H-AI-K!")
      const voiceStart = now + 0.032;
      const voiceDur = 0.145;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, voiceStart);
      master.gain.linearRampToValueAtTime(0.36, voiceStart + 0.016);
      master.gain.setValueAtTime(0.32, voiceStart + voiceDur * 0.65);
      master.gain.exponentialRampToValueAtTime(0.001, voiceStart + voiceDur);
      master.connect(ctx.destination);

      const srcBus = ctx.createGain();
      srcBus.gain.setValueAtTime(0.55, voiceStart);

      [-9, 9].forEach((cents) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.detune.setValueAtTime(cents, voiceStart);
        osc.frequency.setValueAtTime(162, voiceStart);
        osc.frequency.linearRampToValueAtTime(192, voiceStart + 0.045);
        osc.frequency.exponentialRampToValueAtTime(142, voiceStart + voiceDur);
        osc.connect(srcBus);
        osc.start(voiceStart);
        osc.stop(voiceStart + voiceDur + 0.02);
      });

      // Chest resonance reinforcement
      const chest = ctx.createOscillator();
      const chestGain = ctx.createGain();
      chest.type = 'triangle';
      chest.frequency.setValueAtTime(162, voiceStart);
      chest.frequency.exponentialRampToValueAtTime(142, voiceStart + voiceDur);
      chestGain.gain.setValueAtTime(0.18, voiceStart);
      chest.connect(chestGain);
      chestGain.connect(master);
      chest.start(voiceStart);
      chest.stop(voiceStart + voiceDur + 0.02);

      // "AI" vocal tract formants (F1 drops 740->400, F2 rises 1180->2140)
      [
        { fStart: 740, fEnd: 400, q: 4.8, gain: 1.45 },
        { fStart: 1180, fEnd: 2140, q: 6.2, gain: 1.15 },
        { fStart: 2520, fEnd: 2820, q: 8.5, gain: 0.45 },
      ].forEach(({ fStart, fEnd, q, gain: fGain }) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.setValueAtTime(q, voiceStart);
        bp.frequency.setValueAtTime(fStart, voiceStart);
        bp.frequency.exponentialRampToValueAtTime(fEnd, voiceStart + voiceDur * 0.85);
        const g = ctx.createGain();
        g.gain.setValueAtTime(fGain, voiceStart);
        srcBus.connect(bp);
        bp.connect(g);
        g.connect(master);
      });

      // 3. Crisp velar "K" stop release burst
      this._playNoiseBurst(ctx, now + 0.175, 0.032, 'bandpass', 2350, 1250, 0.2, 2.0);
    }

    playSnap(isBlitz, includeHike = true) {
      this.stopAnnouncer();
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      if (includeHike) {
        this.playHike();
      }

      // Crisp low leather thump on snap (timed right with the QB hike peak)
      const thumpAt = includeHike ? now + 0.08 : now;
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
        [0.12, 0.24].forEach((offset) => {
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

    playCrowdCheer(intensity = 'medium') {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const cfg =
        intensity === 'big'
          ? { dur: 2.55, vol: 0.36, claps: 8, peakAt: 0.24, holdTo: 1.35 }
          : intensity === 'small'
          ? { dur: 1.15, vol: 0.2, claps: 3, peakAt: 0.16, holdTo: 0.52 }
          : { dur: 1.75, vol: 0.28, claps: 5, peakAt: 0.2, holdTo: 0.88 };

      const pinkBuf = this._createPinkNoiseBuffer(ctx, cfg.dur + 0.05);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, now);
      master.gain.linearRampToValueAtTime(cfg.vol, now + cfg.peakAt);
      master.gain.setValueAtTime(cfg.vol * 0.9, now + cfg.holdTo);
      master.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur);
      master.connect(ctx.destination);

      // Subtle breathing LFO so the roar undulates naturally like thousands of voices
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(4.2, now);
      lfoGain.gain.setValueAtTime(cfg.vol * 0.14, now);
      lfo.connect(lfoGain);
      lfoGain.connect(master.gain);
      lfo.start(now);
      lfo.stop(now + cfg.dur + 0.04);

      // Layer 1: Deep stadium rumble
      const lowSrc = ctx.createBufferSource();
      lowSrc.buffer = pinkBuf;
      const lowBp = ctx.createBiquadFilter();
      lowBp.type = 'bandpass';
      lowBp.Q.setValueAtTime(1.0, now);
      lowBp.frequency.setValueAtTime(290, now);
      lowBp.frequency.exponentialRampToValueAtTime(380, now + cfg.holdTo);
      const lowG = ctx.createGain();
      lowG.gain.setValueAtTime(0.95, now);
      lowSrc.connect(lowBp);
      lowBp.connect(lowG);
      lowG.connect(master);
      lowSrc.start(now);
      lowSrc.stop(now + cfg.dur + 0.03);

      // Layer 2: Rising vocal roar ("YEEEAAAH!")
      const midSrc = ctx.createBufferSource();
      midSrc.buffer = pinkBuf;
      const midBp = ctx.createBiquadFilter();
      midBp.type = 'bandpass';
      midBp.Q.setValueAtTime(1.5, now);
      midBp.frequency.setValueAtTime(760, now);
      midBp.frequency.exponentialRampToValueAtTime(
        intensity === 'big' ? 1280 : 1080,
        now + cfg.peakAt + 0.3
      );
      midBp.frequency.exponentialRampToValueAtTime(840, now + cfg.dur);
      const midG = ctx.createGain();
      midG.gain.setValueAtTime(1.25, now);
      midSrc.connect(midBp);
      midBp.connect(midG);
      midG.connect(master);
      midSrc.start(now);
      midSrc.stop(now + cfg.dur + 0.03);

      // Layer 3: Bright cheering air / applause wash
      const hiSrc = ctx.createBufferSource();
      hiSrc.buffer = pinkBuf;
      const hiBp = ctx.createBiquadFilter();
      hiBp.type = 'bandpass';
      hiBp.Q.setValueAtTime(1.1, now);
      hiBp.frequency.setValueAtTime(2400, now);
      hiBp.frequency.exponentialRampToValueAtTime(3100, now + cfg.holdTo);
      const hiG = ctx.createGain();
      hiG.gain.setValueAtTime(0.7, now);
      hiSrc.connect(hiBp);
      hiBp.connect(hiG);
      hiG.connect(master);
      hiSrc.start(now);
      hiSrc.stop(now + cfg.dur + 0.03);

      // Staggered stadium clap bursts
      for (let i = 0; i < cfg.claps; i++) {
        const t = now + 0.08 + i * ((cfg.dur * 0.58) / Math.max(1, cfg.claps)) + Math.random() * 0.03;
        this._playNoiseBurst(
          ctx,
          t,
          0.042 + Math.random() * 0.02,
          'bandpass',
          1550 + Math.random() * 650,
          1100,
          0.075 * (intensity === 'big' ? 1.25 : 0.9),
          1.4
        );
      }

      // Big eruption: subtle warm stadium organ/brass swell underneath
      if (intensity === 'big') {
        [261.63, 392.0, 523.25].forEach((freq) => {
          const osc = ctx.createOscillator();
          const lp = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, now + 0.06);
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(950, now + 0.06);
          g.gain.setValueAtTime(0.001, now + 0.06);
          g.gain.linearRampToValueAtTime(0.042, now + 0.25);
          g.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
          osc.connect(lp);
          lp.connect(g);
          g.connect(ctx.destination);
          osc.start(now + 0.06);
          osc.stop(now + 1.4);
        });
      }
    }

    playCrowdBoo(intensity = 'medium') {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const cfg =
        intensity === 'big'
          ? { dur: 2.05, vol: 0.28, voiceVol: 0.16, peakAt: 0.18, holdTo: 1.05 }
          : intensity === 'small'
          ? { dur: 0.95, vol: 0.16, voiceVol: 0.1, peakAt: 0.12, holdTo: 0.42 }
          : { dur: 1.5, vol: 0.22, voiceVol: 0.13, peakAt: 0.16, holdTo: 0.72 };

      const pinkBuf = this._createPinkNoiseBuffer(ctx, cfg.dur + 0.05);

      // Layer 1: Low-mid falling crowd groan/murmur
      const noiseMaster = ctx.createGain();
      noiseMaster.gain.setValueAtTime(0.001, now);
      noiseMaster.gain.linearRampToValueAtTime(cfg.vol, now + cfg.peakAt);
      noiseMaster.gain.setValueAtTime(cfg.vol * 0.85, now + cfg.holdTo);
      noiseMaster.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur);
      noiseMaster.connect(ctx.destination);

      const nSrc = ctx.createBufferSource();
      nSrc.buffer = pinkBuf;
      const nBp = ctx.createBiquadFilter();
      nBp.type = 'bandpass';
      nBp.Q.setValueAtTime(1.8, now);
      nBp.frequency.setValueAtTime(480, now);
      nBp.frequency.exponentialRampToValueAtTime(280, now + cfg.dur);
      nSrc.connect(nBp);
      nBp.connect(noiseMaster);
      nSrc.start(now);
      nSrc.stop(now + cfg.dur + 0.03);

      // Layer 2: Chorus "BOOOO!" formant voices (detuned crowd pitch cluster through "OO" formants)
      const voiceMaster = ctx.createGain();
      voiceMaster.gain.setValueAtTime(0.001, now + 0.04);
      voiceMaster.gain.linearRampToValueAtTime(cfg.voiceVol, now + cfg.peakAt + 0.05);
      voiceMaster.gain.setValueAtTime(cfg.voiceVol * 0.88, now + cfg.holdTo);
      voiceMaster.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur);
      voiceMaster.connect(ctx.destination);

      const srcBus = ctx.createGain();
      srcBus.gain.setValueAtTime(0.32, now);

      [-21, -8, 6, 19].forEach((cents) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.detune.setValueAtTime(cents, now + 0.04);
        osc.frequency.setValueAtTime(134, now + 0.04);
        osc.frequency.exponentialRampToValueAtTime(104, now + cfg.dur);
        osc.connect(srcBus);
        osc.start(now + 0.04);
        osc.stop(now + cfg.dur + 0.03);
      });

      // Rounded "OO" vowel formants for stadium boo
      [
        { fStart: 365, fEnd: 295, q: 5.5, gain: 1.4 },
        { fStart: 760, fEnd: 590, q: 6.5, gain: 0.95 },
        { fStart: 2250, fEnd: 1950, q: 8.5, gain: 0.25 },
      ].forEach(({ fStart, fEnd, q, gain: fGain }) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.setValueAtTime(q, now + 0.04);
        bp.frequency.setValueAtTime(fStart, now + 0.04);
        bp.frequency.exponentialRampToValueAtTime(fEnd, now + cfg.dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(fGain, now + 0.04);
        srcBus.connect(bp);
        bp.connect(g);
        g.connect(voiceMaster);
      });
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

    announceDown(down, yardsToGo, yardLine = null, options = {}) {
      if (this.muted) return;
      this.stopAnnouncer();

      const emphatic =
        typeof options.emphatic === 'boolean'
          ? options.emphatic
          : this.isUserHome && !this.isNeutralSite;
      const isTwoPt = Boolean(options.isTwoPt);
      const isGoal =
        Boolean(options.isGoalToGo) ||
        (yardLine !== null && Math.round(yardLine) + Math.round(yardsToGo || 10) >= 100);
      const dist = Math.max(1, Math.round(yardsToGo || 10));
      const d = Math.max(1, Math.min(4, Math.round(down || 1)));

      this._playPaCue(emphatic, isTwoPt ? 4 : d);

      if (!global.speechSynthesis || typeof global.SpeechSynthesisUtterance !== 'function') {
        return;
      }

      const ordinals = ['First', 'Second', 'Third', 'Fourth'];
      const ord = ordinals[d - 1];
      const distPhrase = isGoal ? 'goal' : String(dist);

      let text;
      if (isTwoPt) {
        text = emphatic ? 'Two-point conversion!' : 'Two-point attempt.';
      } else if (emphatic) {
        if (d === 1) {
          text = isGoal ? 'First and goal!' : 'First down! First and ten!';
        } else if (d === 3) {
          text = isGoal ? "It's third and goal!" : `It's third and ${distPhrase}!`;
        } else if (d === 4) {
          text = isGoal ? 'Fourth and goal!' : `Fourth and ${distPhrase}!`;
        } else {
          text = `${ord} and ${distPhrase}!`;
        }
      } else {
        text = `${ord} and ${distPhrase}.`;
      }

      const speakNow = () => {
        if (this.muted) return;
        try {
          const utter = new global.SpeechSynthesisUtterance(text);
          if (this._announcerVoice) {
            utter.voice = this._announcerVoice;
          }
          utter.lang = (this._announcerVoice && this._announcerVoice.lang) || 'en-US';
          if (emphatic) {
            utter.rate = d === 3 || d === 4 ? 1.02 : 1.08;
            utter.pitch = d === 3 ? 0.96 : 0.92;
            utter.volume = 0.95;
          } else {
            utter.rate = 0.98;
            utter.pitch = 0.78;
            utter.volume = 0.76;
          }
          global.speechSynthesis.speak(utter);
        } catch (_e) {
          // Ignore speech synthesis errors
        }
      };

      // Slight delay so PA mic click / 3rd-down bell leads cleanly into the voice
      this._speechTimer = setTimeout(() => {
        this._speechTimer = null;
        speakNow();
      }, emphatic && (d === 1 || d === 3 || d === 4) ? 140 : 45);
    }
  }

  global.QBAudio = {
    SoundEngine,
  };
})(window);
