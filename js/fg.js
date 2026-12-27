(function (global) {
  'use strict';

  const STORAGE_KEY_BEST = 'qbGame.fgBest';
  const STORAGE_KEY_PUNT_BEST = 'qbGame.puntBest';

  // 10 fixed yard-line spots for Punt Challenge (shuffled randomly each session for consistent max scoring)
  const PUNT_CHALLENGE_SPOTS = [12, 20, 28, 36, 44, 50, 56, 62, 68, 74];
  const PUNT_POINTS_PER_YARD = 10;
  const PUNT_TOUCHBACK_PENALTY = -200;

  function shuffleSpots(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  const START_YARDS = 20;
  const STEP_YARDS = 5;
  const MAX_YARDS = 65;

  const FIELD_HALF_W = 26.665; // Standard 53.33-yd wide field
  const HASH_HALF_W = 3.083;   // NFL hash width matches goalpost width (18.5 ft = 6.167 yds)
  const UPRIGHT_HALF_W = 3.083;
  const CROSSBAR_FT = 10.0;
  const END_ZONE_DEPTH = 10.0;

  const MAX_AIM_ANGLE_DEG = 21.0;
  const POWER_MAX_LINE = 0.90;    // Target line near top of meter (0..1)
  const CONTACT_LINE = 0.11;      // Target line near bottom of meter (0..1)

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function ratingLabel(acc) {
    if (acc >= 0.96) return { text: 'PERFECT!', color: '#22c55e' };
    if (acc >= 0.84) return { text: 'GREAT', color: '#86efac' };
    if (acc >= 0.65) return { text: 'GOOD', color: '#eab308' };
    if (acc >= 0.40) return { text: 'OKAY', color: '#fb923c' };
    return { text: 'POOR', color: '#ef4444' };
  }

  class FgMinigame {
    constructor({ audio, onExit }) {
      this.audio = audio;
      this.onExit = onExit;

      // DOM elements
      this.overlayEl = document.getElementById('fg-overlay');
      this.titleEl = document.getElementById('fg-title');
      this.subtitleEl = this.overlayEl ? this.overlayEl.querySelector('.cheer-subtitle') : null;
      this.canvas = document.getElementById('fg-canvas');
      this.ctx = this.canvas ? this.canvas.getContext('2d') : null;

      this.distLabelEl = document.getElementById('fg-dist-label');
      this.madeLabelEl = document.getElementById('fg-made-label');
      this.bestLabelEl = document.getElementById('fg-best-label');
      this.distEl = document.getElementById('fg-dist');
      this.madeEl = document.getElementById('fg-made');
      this.bestEl = document.getElementById('fg-best');
      this.statusEl = document.getElementById('fg-status');
      this.substatusEl = document.getElementById('fg-substatus');

      // Power/Contact meter DOM
      this.meterWrapEl = document.getElementById('fg-meter-wrap');
      this.meterFillEl = document.getElementById('fg-meter-fill');
      this.meterNeedleEl = document.getElementById('fg-meter-needle');
      this.meterPowerMarkEl = document.getElementById('fg-meter-power-mark');
      this.meterContactMarkEl = document.getElementById('fg-meter-contact-mark');
      this.meterBadgeAimEl = document.getElementById('fg-badge-aim');
      this.meterBadgePowerEl = document.getElementById('fg-badge-power');
      this.meterBadgeContactEl = document.getElementById('fg-badge-contact');

      // Bottom primary contact/action button
      this.actionBtn = document.getElementById('fg-action-btn');
      this.actionLabelEl = document.getElementById('fg-action-label');
      this.actionHintEl = document.getElementById('fg-action-hint');

      // Result bar & nav buttons
      this.resultBarEl = document.getElementById('fg-result-bar');
      this.resultTextEl = document.getElementById('fg-result-text');
      this.playAgainBtn = document.getElementById('fg-play-again-btn');
      this.backMenuBtn = document.getElementById('fg-menu-btn');
      this.closeBtn = document.getElementById('fg-close-btn');

      // Game state
      this.phase = 'IDLE'; // IDLE | AIM | POWER | CONTACT | KICKING | FLIGHT | RESULT_GOOD | GAME_OVER | VICTORY
      this.singleKick = null; // null = standalone minigame; { kind: 'fg'|'pat'|'punt', yardLine, wind, onComplete }
      this.puntChallenge = null; // null or { spots, index, score, touchbacks, totalYards }
      this.kickYards = START_YARDS;
      this.kicksMade = 0;
      this.bestYards = this._loadBest();
      this.bestPuntScore = this._loadPuntBest();

      // Step 1: Aim arrow
      this.aimPhase = 0;       // radians
      this.aimOffset = 0;      // -1..+1 (0 = dead center)
      this.aimLocked = false;
      this.aimAccuracy = 0;

      // Step 2 & 3: Power / Contact vertical bar
      this.meterVal = 0;       // 0..1
      this.meterDir = 1;       // +1 up, -1 down
      this.powerLocked = false;
      this.powerVal = 0;
      this.powerAccuracy = 0;
      this.contactLocked = false;
      this.contactVal = 0;
      this.contactSigned = 0;
      this.contactAccuracy = 0;

      // Kicker run-up & ball flight
      this.kickAnim = 0;       // 0..1 during KICKING
      this.flight = null;      // active ball flight state
      this.rushProgress = 0;   // 0..1 defensive line surge
      this.flashTimer = 0;
      this.flashColor = '#22c55e';
      this.doinkFlash = 0;

      // Timing & canvas sizing
      this._rafId = null;
      this._lastTs = 0;
      this._timers = new Set();
      this.cssWidth = 420;
      this.cssHeight = 420;
      this.dpr = 1;

      this._bindEvents();
      this._syncScoreboard();
    }

    isActive() {
      return this.phase !== 'IDLE';
    }

    _loadBest() {
      try {
        const val = parseInt(global.localStorage.getItem(STORAGE_KEY_BEST), 10);
        return Number.isFinite(val) && val > 0 ? val : 0;
      } catch (_) {
        return 0;
      }
    }

    _saveBest(yards) {
      if (yards <= this.bestYards) return;
      this.bestYards = yards;
      try {
        global.localStorage.setItem(STORAGE_KEY_BEST, String(yards));
      } catch (_) {
        // Ignore storage errors
      }
    }

    _loadPuntBest() {
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY_PUNT_BEST);
        if (raw === null) return null;
        const n = parseInt(raw, 10);
        return Number.isFinite(n) ? n : null;
      } catch (_) {
        return null;
      }
    }

    _savePuntBest(score) {
      if (this.bestPuntScore === null || score > this.bestPuntScore) {
        this.bestPuntScore = score;
        try {
          global.localStorage.setItem(STORAGE_KEY_PUNT_BEST, String(Math.round(score)));
        } catch (_) {
          // Ignore storage errors
        }
      }
    }

    _isPuntMode() {
      return Boolean(
        this.puntChallenge || (this.singleKick && this.singleKick.kind === 'punt')
      );
    }

    _getPuntYardLine() {
      if (this.puntChallenge) {
        return this.puntChallenge.spots[this.puntChallenge.index] ?? 25;
      }
      return this.singleKick ? this.singleKick.yardLine : 25;
    }

    _schedule(fn, ms) {
      const id = global.setTimeout(() => {
        this._timers.delete(id);
        fn();
      }, ms);
      this._timers.add(id);
      return id;
    }

    _clearTimers() {
      for (const id of this._timers) {
        global.clearTimeout(id);
      }
      this._timers.clear();
    }

    _getLevel() {
      if (this.puntChallenge) {
        return 2; // Steady, consistent meter tempo across all 10 punt spots
      }
      if (this.singleKick && this.singleKick.kind === 'punt') {
        return 3;
      }
      return clamp(Math.round((this.kickYards - START_YARDS) / STEP_YARDS), 0, 9);
    }

    _bindEvents() {
      if (this.playAgainBtn) {
        this.playAgainBtn.addEventListener('click', () => this.startGame());
      }
      if (this.backMenuBtn) {
        this.backMenuBtn.addEventListener('click', () => this.close());
      }
      if (this.closeBtn) {
        this.closeBtn.addEventListener('click', () => this.close());
      }

      const handleActionPress = (e) => {
        if (!this.isActive()) return;
        if (this.phase === 'SINGLE_CONFIRM') {
          if (performance.now() < (this._confirmReadyAt || 0)) return;
          e.preventDefault();
          const payload = this._pendingSinglePayload;
          this._pendingSinglePayload = null;
          this._finishSingleKick(payload);
          return;
        }
        if (this.phase !== 'AIM' && this.phase !== 'POWER' && this.phase !== 'CONTACT') return;
        e.preventDefault();
        this._handleTap();
      };

      // Allow tapping anywhere inside the FG overlay to lock Aim / Power / Contact
      global.addEventListener('pointerdown', (e) => {
        if (!this.isActive()) return;
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const target = e.target;
        if (!target || !target.closest || !target.closest('#fg-overlay')) {
          return;
        }
        if (
          target.closest(
            '#fg-close-btn, #fg-play-again-btn, #fg-menu-btn, #hud-menu-btn, #hud-sfx-btn, #hud-fullscreen-btn'
          )
        ) {
          return;
        }
        handleActionPress(e);
      });

      global.addEventListener('resize', () => {
        if (this.isActive()) this._resizeCanvas();
      });

      global.addEventListener('keydown', (e) => {
        if (!this.isActive()) return;
        const pauseEl = document.getElementById('pause-overlay');
        const settingsEl = document.getElementById('settings-overlay');
        if (
          (pauseEl && !pauseEl.classList.contains('hidden')) ||
          (settingsEl && !settingsEl.classList.contains('hidden'))
        ) {
          return;
        }

        if (e.code === 'Escape') {
          if (this.singleKick) return;
          e.preventDefault();
          this.close();
          return;
        }

        if (this.phase === 'SINGLE_CONFIRM') {
          if (e.code === 'Space' || e.code === 'Enter') {
            if (performance.now() < (this._confirmReadyAt || 0)) return;
            e.preventDefault();
            const payload = this._pendingSinglePayload;
            this._pendingSinglePayload = null;
            this._finishSingleKick(payload);
          }
          return;
        }

        if (this.phase === 'GAME_OVER' || this.phase === 'VICTORY') {
          if (this.singleKick) return;
          if (e.code === 'Space' || e.code === 'Enter' || e.key === 'r' || e.key === 'R') {
            e.preventDefault();
            this.startGame();
          }
          return;
        }

        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this._handleTap();
        }
      });
    }

    open() {
      if (!this.overlayEl) return;
      this.singleKick = null;
      this.puntChallenge = null;
      if (this.titleEl) this.titleEl.textContent = 'FG KICKING';
      if (this.subtitleEl) this.subtitleEl.textContent = 'AIM • MAX POWER • CONTACT — 20 TO 65 YARDS';
      if (this.closeBtn) this.closeBtn.classList.remove('hidden');
      this.overlayEl.classList.remove('hidden');
      this._resizeCanvas();
      this.startGame();
      this._startLoop();
    }

    openPuntChallenge() {
      if (!this.overlayEl) return;
      this.singleKick = null;
      if (this.titleEl) this.titleEl.textContent = 'PUNT CHALLENGE';
      if (this.subtitleEl) {
        this.subtitleEl.textContent = '10 RANDOM SPOTS • +10 PTS/YD • TOUCHBACK -200 PTS';
      }
      if (this.closeBtn) this.closeBtn.classList.remove('hidden');
      this.overlayEl.classList.remove('hidden');
      this._resizeCanvas();
      this.startPuntChallenge();
      this._startLoop();
    }

    startPuntChallenge() {
      this._clearTimers();
      this._openLockoutUntil = performance.now() + 360;
      this.puntChallenge = {
        spots: shuffleSpots(PUNT_CHALLENGE_SPOTS),
        index: 0,
        score: 0,
        touchbacks: 0,
        totalYards: 0,
      };
      if (this.resultBarEl) {
        this.resultBarEl.classList.add('hidden');
      }
      this._setupKick();
    }

    openSingleKick({ kind = 'fg', kickYards = 33, yardLine = 25, wind = null, gameStats = null, onComplete = null } = {}) {
      if (!this.overlayEl) return;
      this.puntChallenge = null;
      this.singleKick = {
        kind, // 'fg' | 'pat' | 'punt'
        yardLine,
        wind: wind && wind.mode !== 'off' && wind.mph > 0 ? { ...wind } : null,
        gameStats: gameStats ? { ...gameStats } : null,
        onComplete,
      };
      if (this.titleEl) {
        this.titleEl.textContent =
          kind === 'pat'
            ? 'EXTRA POINT (PAT)'
            : kind === 'punt'
            ? '4TH DOWN PUNT'
            : 'FIELD GOAL';
      }
      if (this.subtitleEl) {
        this.subtitleEl.textContent =
          kind === 'punt'
            ? 'POWER • CONTACT — DIAL IN DISTANCE TO PIN THEM DEEP'
            : kind === 'pat'
            ? '33-YARD EXTRA POINT FOR +1 PT'
            : `${kickYards}-YARD FIELD GOAL FOR +3 PTS`;
      }
      if (this.closeBtn) this.closeBtn.classList.add('hidden');
      if (this.resultBarEl) this.resultBarEl.classList.add('hidden');
      this.overlayEl.classList.remove('hidden');
      this._resizeCanvas();

      this._clearTimers();
      this._pendingSinglePayload = null;
      this._confirmReadyAt = 0;
      this._openLockoutUntil = performance.now() + 420;
      if (kind === 'punt') {
        // Frame field showing distance to opponent's end zone (clamped 30..65 yds)
        this.kickYards = Math.round(clamp(100 - yardLine + 10, 30, 65));
      } else {
        this.kickYards = Math.round(clamp(kickYards, 18, MAX_YARDS));
      }
      this._setupKick();
      this._startLoop();
    }

    _finishSingleKick(payload) {
      const cb = this.singleKick && this.singleKick.onComplete;
      this._clearTimers();
      this._stopLoop();
      this.phase = 'IDLE';
      this.singleKick = null;
      if (this.overlayEl) {
        this.overlayEl.classList.add('hidden');
      }
      if (typeof cb === 'function') {
        cb(payload);
      }
    }

    close() {
      const wasSingle = Boolean(this.singleKick);
      this._clearTimers();
      this._stopLoop();
      this.phase = 'IDLE';
      this.singleKick = null;
      this.puntChallenge = null;
      if (this.overlayEl) {
        this.overlayEl.classList.add('hidden');
      }
      if (!wasSingle && typeof this.onExit === 'function') {
        this.onExit();
      }
    }

    startGame() {
      if (this.puntChallenge) {
        this.startPuntChallenge();
        return;
      }
      this._clearTimers();
      this.kickYards = START_YARDS;
      this.kicksMade = 0;
      if (this.resultBarEl) {
        this.resultBarEl.classList.add('hidden');
      }
      this._setupKick();
    }

    _setupKick() {
      this._clearTimers();
      const isPunt = this._isPuntMode();
      const isPat = Boolean(this.singleKick && this.singleKick.kind === 'pat');

      this.phase = isPunt ? 'POWER' : 'AIM';

      // Start arrow sweeping from a randomized side so player actually tracks it
      this.aimPhase = Math.random() < 0.5 ? -Math.PI * 0.35 : Math.PI * 0.35;
      this.aimOffset = isPunt ? 0 : Math.sin(this.aimPhase);
      this.aimLocked = isPunt;
      this.aimAccuracy = isPunt ? 1.0 : 0;

      this.meterVal = isPunt ? 0.04 : 0;
      this.meterDir = 1;
      this.powerLocked = false;
      this.powerVal = 0;
      this.powerAccuracy = 0;
      this.contactLocked = false;
      this.contactVal = 0;
      this.contactSigned = 0;
      this.contactAccuracy = 0;

      this.kickAnim = 0;
      this.flight = null;
      this.rushProgress = 0;
      this.flashTimer = 0;
      this.doinkFlash = 0;

      this._resetBadges();
      this._syncMeterUI();
      this._syncScoreboard();

      if (isPunt) {
        if (this.meterBadgeAimEl) {
          this.meterBadgeAimEl.textContent = 'PUNT';
          this.meterBadgeAimEl.style.color = '#38bdf8';
          this.meterBadgeAimEl.classList.add('is-set');
        }
        const yd = this._getPuntYardLine();
        const spotText = yd === 50 ? 'THE 50' : yd < 50 ? `OWN ${yd}` : `OPP ${100 - yd}`;
        const toEz = 100 - yd;
        const prefix = this.puntChallenge
          ? `PUNT ${this.puntChallenge.index + 1}/10 FROM ${spotText}`
          : `PUNT FROM ${spotText}`;
        this._setStatus(`${prefix} — SET POWER!`, 'power');
        this._setSubstatus(
          toEz <= 56
            ? `${toEz} YDS TO END ZONE — DIAL POWER TO AVOID TOUCHBACK (-200)`
            : `${toEz} YDS TO END ZONE — TAP NEAR MAX FOR BIG POINTS`
        );
        this._setActionButton('SET POWER', 'TAP / SPACE', 'power', false);
      } else {
        const label = isPat ? `${this.kickYards}-YARD EXTRA POINT` : `${this.kickYards}-YARD FIELD GOAL`;
        this._setStatus(`${label} — LOCK AIM`, 'aim');
        this._setSubstatus('TAP WHEN THE ARROW POINTS THROUGH THE UPRIGHTS');
        this._setActionButton('LOCK AIM', 'TAP / SPACE', 'aim', false);
      }
      this._resizeCanvas();
    }

    _resetBadges() {
      const reset = (el, label) => {
        if (!el) return;
        el.textContent = label;
        el.style.color = '';
        el.classList.remove('is-set');
      };
      reset(this.meterBadgeAimEl, 'AIM: --');
      reset(this.meterBadgePowerEl, 'PWR: --');
      reset(this.meterBadgeContactEl, 'CNT: --');

      if (this.meterPowerMarkEl) this.meterPowerMarkEl.classList.add('hidden');
      if (this.meterContactMarkEl) this.meterContactMarkEl.classList.add('hidden');
    }

    _setBadge(el, prefix, acc) {
      if (!el) return;
      const pct = Math.round(acc * 100);
      const r = ratingLabel(acc);
      el.textContent = `${prefix}: ${pct}%`;
      el.style.color = r.color;
      el.classList.add('is-set');
    }

    _handleTap() {
      if (performance.now() < (this._openLockoutUntil || 0)) return;
      if (this.phase === 'AIM') {
        this._lockAim();
      } else if (this.phase === 'POWER') {
        this._lockPower();
      } else if (this.phase === 'CONTACT') {
        this._lockContact(this.meterVal);
      }
    }

    _lockAim() {
      this.aimLocked = true;
      this.aimAccuracy = clamp(1 - Math.abs(this.aimOffset), 0, 1);
      this._setBadge(this.meterBadgeAimEl, 'AIM', this.aimAccuracy);

      if (this.audio && typeof this.audio.playFgLock === 'function') {
        this.audio.playFgLock(this.aimAccuracy);
      }

      // Immediately start Step 2: Power bar rising from bottom toward MAX line
      this.phase = 'POWER';
      this.meterVal = 0.02;
      this.meterDir = 1;
      const r = ratingLabel(this.aimAccuracy);
      this._setStatus(`AIM ${r.text} — TAP NEAR MAX LINE!`, 'power');
      this._setSubstatus('STOP THE BAR AS CLOSE TO THE TOP MAX LINE AS POSSIBLE');
      this._setActionButton('SET POWER', 'TAP NEAR TOP MAX', 'power', false);
    }

    _lockPower() {
      this.powerLocked = true;
      this.powerVal = this.meterVal;

      // Penalize overshooting above MAX line slightly more than falling slightly short
      const rawErr =
        this.powerVal > POWER_MAX_LINE
          ? (this.powerVal - POWER_MAX_LINE) * 1.45
          : POWER_MAX_LINE - this.powerVal;
      this.powerAccuracy = clamp(1 - rawErr / 0.56, 0, 1);

      this._setBadge(this.meterBadgePowerEl, 'PWR', this.powerAccuracy);
      if (this.meterPowerMarkEl) {
        this.meterPowerMarkEl.style.bottom = `${(this.powerVal * 100).toFixed(1)}%`;
        this.meterPowerMarkEl.classList.remove('hidden');
      }

      if (this.audio && typeof this.audio.playFgLock === 'function') {
        this.audio.playFgLock(this.powerAccuracy);
      }

      // Immediately reverse bar heading DOWN toward the CONTACT line at the bottom!
      this.phase = 'CONTACT';
      this.meterDir = -1;
      const r = ratingLabel(this.powerAccuracy);
      this._setStatus(`POWER ${r.text} — HIT CONTACT!`, 'contact');
      this._setSubstatus('TAP AS THE BAR HITS THE CONTACT ZONE AT THE BOTTOM');
      this._setActionButton('CONTACT!', 'TAP AT BOTTOM LINE', 'contact', false);
    }

    _lockContact(val, autoDuff = false) {
      this.contactLocked = true;
      this.contactVal = clamp(val, 0, 1);
      this.contactSigned = this.contactVal - CONTACT_LINE;

      if (autoDuff) {
        this.contactAccuracy = 0.05;
      } else {
        const err = Math.abs(this.contactSigned);
        this.contactAccuracy = clamp(1 - err / 0.42, 0, 1);
      }

      this._setBadge(this.meterBadgeContactEl, 'CNT', this.contactAccuracy);
      if (this.meterContactMarkEl) {
        this.meterContactMarkEl.style.bottom = `${(this.contactVal * 100).toFixed(1)}%`;
        this.meterContactMarkEl.classList.remove('hidden');
      }

      this.phase = 'KICKING';
      this.kickAnim = 0;
      const r = ratingLabel(this.contactAccuracy);
      this._setStatus(autoDuff ? 'DUFFED IT!' : `CONTACT ${r.text}`, 'flight');
      this._setSubstatus('BALL IS UP...');
      this._setActionButton('KICKING...', '', 'locked', true);
    }

    _launchBall() {
      const p = this.powerAccuracy;
      const c = this.contactAccuracy;
      const a = this.aimAccuracy;

      const wind = this.singleKick && this.singleKick.wind;
      const windMph = wind && Number.isFinite(wind.mph) ? wind.mph : 0;
      const windAngle = wind && Number.isFinite(wind.angle) ? wind.angle : 0;
      const windCrossMph = windMph * Math.cos(windAngle);
      const windTailMph = windMph * Math.sin(windAngle);

      if (this._isPuntMode()) {
        // Punt physics: power bar controls distance directly (so near midfield you can dial it back)
        const rawPowerFactor =
          this.powerVal > POWER_MAX_LINE
            ? clamp(1.0 - (this.powerVal - POWER_MAX_LINE) * 1.4, 0.72, 1.0)
            : clamp(this.powerVal / POWER_MAX_LINE, 0.12, 1.0);
        const contactFactor = 0.50 + 0.50 * c;
        const basePunt = (14.0 + 41.0 * rawPowerFactor) * contactFactor;
        const windBonus = windTailMph * 0.35;
        const puntYards = Math.round(clamp(basePunt + windBonus, 12, 72));
        const losYard = this._getPuntYardLine();
        const landingYard = losYard + puntYards;
        const isTouchback = landingYard >= 100;
        const cpuStartYard = isTouchback ? 20 : Math.max(1, 100 - landingYard);

        // True field coordinates for punt: 0 = own goal line, 100 = opp goal line
        const punterYard = Math.max(-8, losYard - 13);
        const startY = punterYard + 2.2;
        const endY = Math.min(109.5, landingYard);
        const distToGoal = 100 - losYard;
        const apexFt = clamp(28.0 + puntYards * 0.45, 24.0, 56.0);
        const duration = clamp(1.35 + puntYards * 0.018, 1.35, 2.55);

        if (this.audio && typeof this.audio.playFgKick === 'function') {
          this.audio.playFgKick(c);
        }

        this.phase = 'FLIGHT';
        this.flight = {
          isPunt: true,
          elapsed: 0,
          duration,
          totalRange: Math.max(10, endY - startY),
          startY,
          endY,
          carryYards: puntYards,
          puntYards,
          landingYard,
          isTouchback,
          cpuStartYard,
          distToGoal,
          launchAngleRad: 0,
          windDriftX: 0,
          apexFt,
          outcome: isTouchback ? 'TOUCHBACK' : 'PUNT_DOWNED',
          isDoink: false,
          doinkType: null,
          doinkTriggered: false,
          evaluated: false,
          tCrossbar: 1,
          xAtPosts: 0,
          zAtPosts: 0,
          x: 0,
          y: startY,
          z: 2.5,
          deflectVx: 0,
          deflectVy: 0,
          trail: [{ x: 0, y: startY, z: 2.5 }],
        };
        return;
      }

      // Exact distance formula:
      // All 3 perfect (1, 1, 1) => 12 + 27.5 + 22.0 + 4.0 = 65.5 yards (clears 65-yd FG!).
      // Any slight dip below ~98.5% on any of the 3 falls short of 65 yards.
      const windDistBonus = windTailMph * 0.25;
      const carryYards = Math.max(
        10,
        12.0 + 27.5 * p + 22.0 * c + 4.0 * Math.pow(p * c * a, 2) + windDistBonus
      );

      // Launch angle from aim + subtle hook/push if contact was off-time
      const contactDriftDeg = this.contactSigned * (1 - c) * 14.0;
      const launchAngleDeg = this.aimOffset * MAX_AIM_ANGLE_DEG + contactDriftDeg;
      const launchAngleRad = (launchAngleDeg * Math.PI) / 180;

      // Crosswind drift at the crossbar plane (yards)
      const windDriftX = windCrossMph * (this.kickYards / 45.0) * 0.14;

      // Parabolic apex scales with carry distance (25..46 ft)
      const apexFt = clamp(16.0 + carryYards * 0.45, 16.0, 48.0);
      // Solve totalRange so z(carryYards) === CROSSBAR_FT on the descending half
      const uCross = 0.5 + 0.5 * Math.sqrt(Math.max(0.01, 1 - CROSSBAR_FT / apexFt));
      const totalRange = carryYards / uCross;

      // Flight duration scales naturally with distance (1.1s short -> 2.15s bomb)
      const duration = clamp(0.95 + totalRange * 0.0175, 1.05, 2.25);

      // Evaluate what happens at the crossbar plane (y = 0, forward distance = kickYards)
      const forwardMax = totalRange * Math.cos(launchAngleRad);
      const xAtPosts = this.kickYards * Math.tan(launchAngleRad) + windDriftX;
      const uAtPosts = this.kickYards / Math.max(1, forwardMax);
      const zAtPosts =
        uAtPosts > 0 && uAtPosts < 1 ? 4 * apexFt * uAtPosts * (1 - uAtPosts) : -5;

      const absX = Math.abs(xAtPosts);
      const uprightEdgeDist = Math.abs(absX - UPRIGHT_HALF_W);

      let outcome = 'GOOD';
      let isDoink = false;
      let doinkType = null; // 'left' | 'right' | 'crossbar'

      if (absX <= UPRIGHT_HALF_W - 0.28) {
        if (zAtPosts >= CROSSBAR_FT) {
          outcome = 'GOOD';
        } else if (zAtPosts >= CROSSBAR_FT - 1.6) {
          outcome = 'SHORT';
          isDoink = true;
          doinkType = 'crossbar';
        } else {
          outcome = 'SHORT';
        }
      } else if (uprightEdgeDist <= 0.34 && zAtPosts >= CROSSBAR_FT - 0.8) {
        // Hits left or right upright!
        isDoink = true;
        doinkType = xAtPosts < 0 ? 'left' : 'right';
        // Slight inside hit can lucky-doink in; outside hit bounces out
        outcome = absX <= UPRIGHT_HALF_W ? 'GOOD' : xAtPosts < 0 ? 'WIDE_LEFT' : 'WIDE_RIGHT';
      } else if (zAtPosts < CROSSBAR_FT && carryYards < this.kickYards - 3) {
        outcome = 'SHORT';
      } else {
        outcome = xAtPosts < 0 ? 'WIDE_LEFT' : 'WIDE_RIGHT';
      }

      // Compute time when ball reaches crossbar plane y = 0
      const tCrossbar = this.kickYards / Math.max(1, forwardMax);

      if (this.audio && typeof this.audio.playFgKick === 'function') {
        this.audio.playFgKick(c);
      }

      this.phase = 'FLIGHT';
      this.flight = {
        elapsed: 0,
        duration,
        totalRange,
        carryYards,
        launchAngleRad,
        windDriftX,
        apexFt,
        outcome,
        isDoink,
        doinkType,
        doinkTriggered: false,
        evaluated: false,
        tCrossbar,
        xAtPosts,
        zAtPosts,
        // Current ball world coordinates
        x: 0,
        y: this.kickYards,
        z: 0.5,
        // Post-doink deflection velocity
        deflectVx: 0,
        deflectVy: 0,
        trail: [{ x: 0, y: this.kickYards, z: 0.5 }],
      };
    }

    _finishKickEvaluation() {
      const f = this.flight;
      if (!f || f.evaluated) return;
      f.evaluated = true;

      const distRounded = Math.min(65.5, f.carryYards).toFixed(1);
      const isGood = f.outcome === 'GOOD';

      if (this.puntChallenge) {
        const pc = this.puntChallenge;
        const isTb = f.isTouchback;
        const pts = isTb ? PUNT_TOUCHBACK_PENALTY : f.puntYards * PUNT_POINTS_PER_YARD;
        pc.score += pts;
        pc.totalYards += f.puntYards;
        if (isTb) pc.touchbacks += 1;

        this.flashColor = isTb ? '#ef4444' : '#22c55e';
        this.flashTimer = 0.45;
        if (isTb) {
          if (this.audio && typeof this.audio.playFgMiss === 'function') {
            this.audio.playFgMiss();
          }
          if (this.audio && typeof this.audio.playCrowdForPlayerEvent === 'function') {
            this.audio.playCrowdForPlayerEvent('bad', 'small');
          }
          if (this.audio && typeof this.audio.announceClip === 'function') {
            this.audio.announceClip('touchback', { delayMs: 140, emphatic: false });
          }
          this._setStatus(`TOUCHBACK! (${PUNT_TOUCHBACK_PENALTY} PTS)`, 'error');
          this._setSubstatus(`${f.puntYards}-YD PUNT INTO THE END ZONE`);
        } else {
          if (this.audio && typeof this.audio.playFgGood === 'function') {
            this.audio.playFgGood(false);
          }
          if (
            f.cpuStartYard <= 15 &&
            this.audio &&
            typeof this.audio.playCrowdForPlayerEvent === 'function'
          ) {
            this.audio.playCrowdForPlayerEvent('good', 'medium');
          }
          this._setStatus(`${f.puntYards}-YARD PUNT (+${pts} PTS)`, 'success');
          this._setSubstatus(`DOWNED AT OPP ${f.cpuStartYard}!`);
        }

        const isLast = pc.index + 1 >= pc.spots.length;
        if (isLast) {
          this._savePuntBest(pc.score);
          this._syncScoreboard();
          this.phase = 'VICTORY';
          const avgYds = (pc.totalYards / pc.spots.length).toFixed(1);
          const bestStr =
            this.bestPuntScore !== null ? this.bestPuntScore.toLocaleString('en-US') : '--';
          this._showResultBar(
            `FINAL SCORE: ${pc.score.toLocaleString('en-US')} PTS  •  AVG ${avgYds} YDS  •  ${pc.touchbacks} TB  •  BEST: ${bestStr}`
          );
        } else {
          this._syncScoreboard();
          this.phase = 'RESULT_GOOD';
          this._setActionButton('NEXT PUNT...', '', 'locked', true);
          this._schedule(() => {
            if (this.phase !== 'RESULT_GOOD' || !this.puntChallenge) return;
            this.puntChallenge.index += 1;
            this._setupKick();
          }, 1850);
        }
        return;
      }

      if (this.singleKick) {
        if (this.singleKick.kind === 'punt') {
          this.phase = 'SINGLE_CONFIRM';
          const isTb = f.isTouchback;
          this.flashColor = isTb ? '#eab308' : '#22c55e';
          this.flashTimer = 0.45;
          if (this.audio && typeof this.audio.playFgGood === 'function') {
            this.audio.playFgGood(false);
          }
          if (this.audio && typeof this.audio.playCrowdForPlayerEvent === 'function') {
            if (isTb) {
              this.audio.playCrowdForPlayerEvent('bad', 'small');
              if (typeof this.audio.announceClip === 'function') {
                this.audio.announceClip('touchback', { delayMs: 140, emphatic: false });
              }
            } else if (f.cpuStartYard <= 15) {
              this.audio.playCrowdForPlayerEvent('good', 'medium');
            }
          }
          const spotStr = isTb
            ? 'TOUCHBACK — CPU AT OWN 20'
            : `DOWNED AT OPP ${f.cpuStartYard}!`;
          this._setStatus(`${f.puntYards}-YARD PUNT`, isTb ? 'power' : 'success');
          this._setSubstatus(spotStr);
          this._pendingSinglePayload = {
            kind: 'punt',
            puntYards: f.puntYards,
            isTouchback: isTb,
            cpuStartYard: f.cpuStartYard,
          };
          this._confirmReadyAt = performance.now() + 480;
          this._setActionButton('CONTINUE', 'TAP / SPACE', 'locked', true);
          this._schedule(() => {
            if (this.phase !== 'SINGLE_CONFIRM') return;
            this._setActionButton('CONTINUE', 'TAP / SPACE', isTb ? 'power' : 'success', false);
          }, 480);
          return;
        }

        const isPat = this.singleKick.kind === 'pat';
        const isGood = f.outcome === 'GOOD';
        if (this.singleKick.gameStats) {
          if (isPat) {
            this.singleKick.gameStats.patAtt += 1;
            if (isGood) this.singleKick.gameStats.patMade += 1;
          } else {
            this.singleKick.gameStats.fgAtt += 1;
            if (isGood) this.singleKick.gameStats.fgMade += 1;
          }
          this._syncScoreboard();
        }
        this.phase = 'SINGLE_CONFIRM';
        this.flashColor = isGood ? '#22c55e' : '#ef4444';
        this.flashTimer = 0.45;
        if (isGood) {
          if (this.audio && typeof this.audio.playFgGood === 'function') {
            this.audio.playFgGood(false);
          }
          if (this.audio && typeof this.audio.playCrowdForPlayerEvent === 'function') {
            const cheerLevel = isPat ? 'small' : this.kickYards >= 50 ? 'big' : 'medium';
            this.audio.playCrowdForPlayerEvent('good', cheerLevel);
          }
          if (this.audio && typeof this.audio.announceEvent === 'function') {
            this.audio.announceEvent('fg_good');
          }
          const title = isPat
            ? f.isDoink
              ? 'DOINK... EXTRA POINT IS GOOD! (+1)'
              : 'EXTRA POINT IS GOOD! (+1)'
            : f.isDoink
            ? `DOINK... ${this.kickYards}-YD FG IS GOOD! (+3)`
            : `${this.kickYards}-YD FIELD GOAL IS GOOD! (+3)`;
          this._setStatus(title, 'success');
          this._setSubstatus(`KICK CARRY: ${distRounded} YDS`);
        } else {
          if (this.audio && typeof this.audio.playFgMiss === 'function') {
            this.audio.playFgMiss();
          }
          if (this.audio && typeof this.audio.playCrowdForPlayerEvent === 'function') {
            this.audio.playCrowdForPlayerEvent('bad', 'medium');
          }
          if (this.audio && typeof this.audio.announceEvent === 'function') {
            this.audio.announceEvent('fg_miss');
          }
          let missTitle = isPat ? 'EXTRA POINT NO GOOD!' : 'FIELD GOAL NO GOOD!';
          if (f.isDoink && f.doinkType === 'crossbar') missTitle = 'DOINK OFF THE CROSSBAR!';
          else if (f.isDoink) missTitle = `DOINK! WIDE ${f.doinkType === 'left' ? 'LEFT' : 'RIGHT'}!`;
          else if (f.outcome === 'SHORT') missTitle = `SHORT! (${distRounded} YDS)`;
          else if (f.outcome === 'WIDE_LEFT') missTitle = 'WIDE LEFT!';
          else if (f.outcome === 'WIDE_RIGHT') missTitle = 'WIDE RIGHT!';
          this._setStatus(missTitle, 'error');
          this._setSubstatus(`MISSED FROM ${this.kickYards} YDS  •  CARRY ${distRounded} YDS`);
        }
        this._pendingSinglePayload = {
          kind: this.singleKick.kind,
          good: isGood,
          kickYards: this.kickYards,
          carryYards: f.carryYards,
          outcome: f.outcome,
          isDoink: f.isDoink,
        };
        this._confirmReadyAt = performance.now() + 480;
        this._setActionButton('CONTINUE', 'TAP / SPACE', 'locked', true);
        this._schedule(() => {
          if (this.phase !== 'SINGLE_CONFIRM') return;
          this._setActionButton('CONTINUE', 'TAP / SPACE', isGood ? 'success' : 'error', false);
        }, 480);
        return;
      }

      if (isGood) {
        this.kicksMade += 1;
        this._saveBest(this.kickYards);
        this._syncScoreboard();

        this.flashColor = '#22c55e';
        this.flashTimer = 0.45;

        const isMaxRecord = this.kickYards >= MAX_YARDS;
        if (this.audio && typeof this.audio.playFgGood === 'function') {
          this.audio.playFgGood(isMaxRecord);
        }
        if (this.audio && typeof this.audio.playCrowdForPlayerEvent === 'function') {
          this.audio.playCrowdForPlayerEvent(
            'good',
            isMaxRecord || this.kickYards >= 50 ? 'big' : 'medium'
          );
        }
        if (this.audio && typeof this.audio.announceEvent === 'function') {
          this.audio.announceEvent('fg_good');
        }

        if (isMaxRecord) {
          this.phase = 'VICTORY';
          this._setStatus(
            f.isDoink ? 'DOINK & IN! 65-YARD RECORD!' : '65-YARD FIELD GOAL IS GOOD!',
            'success'
          );
          this._setSubstatus(`ABSOLUTE MAX CLEARED! (${distRounded} YD KICK)`);
          this._showResultBar(
            `PERFECT KICKER! CLEARED ALL ${this.kicksMade} KICKS TO ${MAX_YARDS} YDS  •  BEST: ${this.bestYards} YD`
          );
        } else {
          this.phase = 'RESULT_GOOD';
          const headline = f.isDoink
            ? `DOINK... IT'S GOOD! (${this.kickYards} YDS)`
            : `IT'S GOOD! (${this.kickYards} YDS)`;
          this._setStatus(headline, 'success');
          this._setSubstatus(`KICK CARRY: ${distRounded} YDS — MOVING BACK TO ${this.kickYards + STEP_YARDS} YDS`);
          this._schedule(() => {
            if (this.phase !== 'RESULT_GOOD') return;
            this.kickYards += STEP_YARDS;
            this._setupKick();
          }, 1350);
        }
      } else {
        this.phase = 'GAME_OVER';
        this.flashColor = '#ef4444';
        this.flashTimer = 0.45;

        if (this.audio && typeof this.audio.playFgMiss === 'function') {
          this.audio.playFgMiss();
        }
        if (this.audio && typeof this.audio.playCrowdForPlayerEvent === 'function') {
          this.audio.playCrowdForPlayerEvent('bad', 'medium');
        }
        if (this.audio && typeof this.audio.announceEvent === 'function') {
          this.audio.announceEvent('fg_miss');
        }

        let missTitle = 'NO GOOD!';
        if (f.isDoink && f.doinkType === 'crossbar') {
          missTitle = 'DOINK OFF THE CROSSBAR!';
        } else if (f.isDoink) {
          missTitle = `DOINK! WIDE ${f.doinkType === 'left' ? 'LEFT' : 'RIGHT'}!`;
        } else if (f.outcome === 'SHORT') {
          missTitle = `SHORT! (${distRounded} YDS)`;
        } else if (f.outcome === 'WIDE_LEFT') {
          missTitle = 'WIDE LEFT!';
        } else if (f.outcome === 'WIDE_RIGHT') {
          missTitle = 'WIDE RIGHT!';
        }

        this._setStatus(missTitle, 'error');
        this._setSubstatus(
          `MISSED FROM ${this.kickYards} YDS  •  CARRY ${distRounded} YDS`
        );

        const longestMade = this.kicksMade > 0 ? this.kickYards - STEP_YARDS : 0;
        const summary =
          longestMade > 0
            ? `MADE ${this.kicksMade} IN A ROW (LONG: ${longestMade} YD)  •  BEST: ${this.bestYards} YD`
            : `MISSED AT ${START_YARDS} YDS  •  BEST: ${this.bestYards > 0 ? `${this.bestYards} YD` : '--'}`;
        this._showResultBar(summary);
      }
    }

    _showResultBar(text) {
      if (this.resultTextEl) this.resultTextEl.textContent = text;
      if (this.resultBarEl) this.resultBarEl.classList.remove('hidden');
      this._setActionButton('DONE', '', 'locked', true);
    }

    _startLoop() {
      this._stopLoop();
      this._lastTs = performance.now();
      const tick = (ts) => {
        if (!this.isActive()) {
          this._rafId = null;
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
        this._lastTs = ts;
        this._update(dt);
        this._render();
        this._rafId = global.requestAnimationFrame(tick);
      };
      this._rafId = global.requestAnimationFrame(tick);
    }

    _stopLoop() {
      if (this._rafId !== null) {
        global.cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }

    _update(dt) {
      const level = this._getLevel();

      if (this.flashTimer > 0) {
        this.flashTimer = Math.max(0, this.flashTimer - dt);
      }
      if (this.doinkFlash > 0) {
        this.doinkFlash = Math.max(0, this.doinkFlash - dt);
      }

      if (this.phase === 'AIM') {
        // Slowly on 20 yd kicks, progressively faster up to 65 yds
        const omega = 1.05 + level * 0.28;
        this.aimPhase += omega * dt;
        this.aimOffset = Math.sin(this.aimPhase);
      } else if (this.phase === 'POWER') {
        // Vertical bar sweeps smoothly up & down until player taps near MAX line
        const speed = 0.84 + level * 0.115;
        this.meterVal += this.meterDir * speed * dt;
        if (this.meterVal >= 1.0) {
          this.meterVal = 1.0;
          this.meterDir = -1;
        } else if (this.meterVal <= 0.02) {
          this.meterVal = 0.02;
          this.meterDir = 1;
        }
        this._syncMeterUI();
      } else if (this.phase === 'CONTACT') {
        // Bar drops back down toward the CONTACT line at the bottom
        const speed = 0.88 + level * 0.125;
        this.meterVal -= speed * dt;
        if (this.meterVal <= 0) {
          this.meterVal = 0;
          this._syncMeterUI();
          this._lockContact(0, true);
        } else {
          this._syncMeterUI();
        }
      } else if (this.phase === 'KICKING') {
        this.kickAnim += dt / 0.18;
        this.rushProgress = Math.min(0.45, this.kickAnim * 0.45);
        if (this.kickAnim >= 1.0) {
          this.kickAnim = 1.0;
          this._launchBall();
        }
      } else if (this.phase === 'FLIGHT' && this.flight) {
        const f = this.flight;
        f.elapsed += dt;
        this.rushProgress = Math.min(1.0, 0.45 + f.elapsed * 0.9);
        const t = f.elapsed / f.duration;

        if (f.doinkTriggered) {
          // Deflected tumble after hitting upright or crossbar
          f.x += f.deflectVx * dt;
          f.y += f.deflectVy * dt;
          f.z = Math.max(0, f.z - 16 * dt);
          if (f.trail.length < 120) {
            f.trail.push({ x: f.x, y: f.y, z: f.z });
          }
          if (f.elapsed >= f.doinkAt + 0.52) {
            this._finishKickEvaluation();
          }
        } else {
          const clampedT = f.isPunt ? Math.min(1.0, t) : Math.min(1.18, t);
          if (f.isPunt) {
            f.x = 0;
            f.y = f.startY + clampedT * (f.endY - f.startY);
            f.z = Math.max(0, 4 * f.apexFt * clampedT * (1 - clampedT));
          } else {
            const dist = clampedT * f.totalRange;
            const forward = dist * Math.cos(f.launchAngleRad);
            const windRatio = f.tCrossbar > 0 ? clamp(clampedT / f.tCrossbar, 0, 1.35) : clampedT;
            const windX = (f.windDriftX || 0) * windRatio * windRatio;
            const lateral = dist * Math.sin(f.launchAngleRad) + windX;

            f.x = lateral;
            f.y = this.kickYards - forward;
            f.z = Math.max(0, 4 * f.apexFt * clampedT * (1 - clampedT));
          }

          if (f.trail.length < 120) {
            f.trail.push({ x: f.x, y: f.y, z: f.z });
          }

          if (f.isPunt) {
            if (!f.evaluated && clampedT >= 1.0) {
              this._finishKickEvaluation();
            }
          } else if (f.isDoink && !f.doinkTriggered && f.y <= 0.15) {
            f.doinkTriggered = true;
            f.doinkAt = f.elapsed;
            this.doinkFlash = 0.5;
            if (this.audio && typeof this.audio.playFgDoink === 'function') {
              this.audio.playFgDoink();
            }
            if (this.audio && typeof this.audio.announceClip === 'function') {
              this.audio.announceClip('fg_doink', { delayMs: 120, emphatic: true });
            }
            if (f.doinkType === 'crossbar') {
              f.deflectVx = (Math.random() - 0.5) * 4;
              f.deflectVy = 8.5; // bounces back short into end zone
            } else if (f.outcome === 'GOOD') {
              // Lucky doink in!
              f.deflectVx = f.doinkType === 'left' ? 5.5 : -5.5;
              f.deflectVy = -7.5;
            } else {
              // Bounces wide out
              f.deflectVx = f.doinkType === 'left' ? -8.5 : 8.5;
              f.deflectVy = 4.0;
            }
          } else if (!f.evaluated) {
            // Evaluate once ball passes the goalposts or hits the ground short
            const passedPosts = f.y <= -4.5;
            const landedShort = clampedT >= 1.0 && f.y > 0;
            if (passedPosts || landedShort) {
              this._finishKickEvaluation();
            }
          }
        }
      }
    }

    _syncMeterUI() {
      const pct = clamp(this.meterVal * 100, 0, 100);
      if (this.meterFillEl) {
        this.meterFillEl.style.height = `${pct.toFixed(1)}%`;
      }
      if (this.meterNeedleEl) {
        this.meterNeedleEl.style.bottom = `${pct.toFixed(1)}%`;
      }
      if (this.meterWrapEl) {
        this.meterWrapEl.dataset.phase = this.phase.toLowerCase();
      }
    }

    _syncScoreboard() {
      const bestMetric = this.bestEl ? this.bestEl.closest('.cheer-metric') : null;
      if (this.puntChallenge) {
        if (bestMetric) bestMetric.classList.remove('hidden');
        const pc = this.puntChallenge;
        if (this.distLabelEl) this.distLabelEl.textContent = 'PUNT';
        if (this.madeLabelEl) this.madeLabelEl.textContent = 'SCORE';
        if (this.bestLabelEl) this.bestLabelEl.textContent = 'BEST';
        if (this.distEl) this.distEl.textContent = `${Math.min(pc.index + 1, pc.spots.length)}/${pc.spots.length}`;
        if (this.madeEl) this.madeEl.textContent = pc.score.toLocaleString('en-US');
        if (this.bestEl) {
          this.bestEl.textContent =
            this.bestPuntScore !== null ? this.bestPuntScore.toLocaleString('en-US') : '--';
        }
        return;
      }

      // Hide "BEST" in FG / PAT / In-Game Punt views
      if (bestMetric) bestMetric.classList.add('hidden');

      if (this.distLabelEl) this.distLabelEl.textContent = 'DIST';
      if (this.madeLabelEl) this.madeLabelEl.textContent = 'MADE';
      if (this.distEl) {
        if (this.singleKick && this.singleKick.kind === 'punt') {
          const yd = Math.round(this.singleKick.yardLine);
          this.distEl.textContent =
            yd === 50 ? '50 YD' : yd < 50 ? `OWN ${yd}` : `OPP ${100 - yd}`;
        } else {
          this.distEl.textContent = `${this.kickYards} YD`;
        }
      }
      if (this.madeEl) {
        if (this.singleKick && this.singleKick.gameStats) {
          const gs = this.singleKick.gameStats;
          if (this.singleKick.kind === 'pat') {
            this.madeLabelEl.textContent = 'GAME XP';
            this.madeEl.textContent = `${gs.patMade}/${gs.patAtt} XP`;
          } else if (this.singleKick.kind === 'fg') {
            this.madeLabelEl.textContent = 'GAME FG';
            this.madeEl.textContent = `${gs.fgMade}/${gs.fgAtt} FG`;
          } else {
            this.madeLabelEl.textContent = 'PUNTS';
            this.madeEl.textContent = String(gs.punts || 0);
          }
        } else {
          this.madeEl.textContent = String(this.kicksMade);
        }
      }
    }

    _setStatus(text, tone) {
      if (!this.statusEl) return;
      this.statusEl.textContent = text;
      this.statusEl.dataset.tone = tone || 'neutral';
    }

    _setSubstatus(text) {
      if (!this.substatusEl) return;
      this.substatusEl.textContent = text;
    }

    _setActionButton(label, hint, tone, disabled) {
      if (!this.actionBtn) return;
      this.actionBtn.disabled = Boolean(disabled);
      this.actionBtn.dataset.tone = tone || 'neutral';
      if (this.actionLabelEl) this.actionLabelEl.textContent = label;
      if (this.actionHintEl) this.actionHintEl.textContent = hint || '';
    }

    _resizeCanvas() {
      if (!this.canvas) return;
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const w = Math.max(200, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      if (w === this.cssWidth && h === this.cssHeight && this.canvas.width > 0) return;

      this.cssWidth = w;
      this.cssHeight = h;
      this.dpr = global.devicePixelRatio || 1;
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
    }

    _getCamera() {
      const isPunt = this._isPuntMode();
      if (isPunt) {
        const losYard = this._getPuntYardLine();
        const punterYard = Math.max(-8, losYard - 13);
        const viewBotYard = punterYard - 5.5;
        const viewTopYard = Math.min(110.5, Math.max(losYard + 58, punterYard + 68));
        const worldH = viewTopYard - viewBotYard;
        const pxPerYdY = this.cssHeight / worldH;
        const minWorldW = FIELD_HALF_W * 2 + 4;
        const pxPerYdX = this.cssWidth / minWorldW;
        const scale = Math.min(pxPerYdY, pxPerYdX);
        const centerX = this.cssWidth / 2;
        const usedH = worldH * scale;
        const topOffset = (this.cssHeight - usedH) / 2;

        return {
          isPunt: true,
          losYard,
          punterYard,
          viewBotYard,
          viewTopYard,
          scale,
          worldToScreen: (wx, fieldYard) => ({
            x: centerX + wx * scale,
            y: topOffset + (viewTopYard - fieldYard) * scale,
          }),
        };
      }

      // Frame from behind the goalposts (y = -7) to behind the kicker (y = kickYards + 9)
      const yTop = -7.5;
      const yBot = this.kickYards + 9.0;
      const worldH = yBot - yTop;
      const pxPerYdY = this.cssHeight / worldH;

      // Ensure at least ~34 yards wide is visible so the field & uprights always feel well-proportioned
      const minWorldW = Math.min(FIELD_HALF_W * 2 + 4, Math.max(30, this.kickYards * 0.72));
      const pxPerYdX = this.cssWidth / minWorldW;
      const scale = Math.min(pxPerYdY, pxPerYdX);

      const centerX = this.cssWidth / 2;
      const usedH = worldH * scale;
      const topOffset = (this.cssHeight - usedH) / 2;

      return {
        isPunt: false,
        scale,
        yTop,
        worldToScreen: (wx, wy) => ({
          x: centerX + wx * scale,
          y: topOffset + (wy - yTop) * scale,
        }),
      };
    }

    _render() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const cam = this._getCamera();

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Black turf background (matches main qbGame)
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

      this._drawField(ctx, cam);
      if (!this._isPuntMode()) {
        this._drawGoalposts(ctx, cam);
      }
      this._drawPlayers(ctx, cam);

      // Draw aim arrow when aiming or locked before launch (not on punts)
      if (
        !this._isPuntMode() &&
        (this.phase === 'AIM' ||
          this.phase === 'POWER' ||
          this.phase === 'CONTACT' ||
          this.phase === 'KICKING')
      ) {
        this._drawAimArrow(ctx, cam);
      }

      // Draw ball (on tee or in flight)
      if (this.flight) {
        this._drawFlightBall(ctx, cam, this.flight);
      } else {
        this._drawBallOnTee(ctx, cam);
      }

      if (this.singleKick && this.singleKick.wind && this.singleKick.wind.mph > 0) {
        this._drawWindBadge(ctx, this.singleKick.wind);
      }

      // Edge feedback flash on GOOD / MISS
      if (this.flashTimer > 0) {
        ctx.save();
        ctx.globalAlpha = (this.flashTimer / 0.45) * 0.42;
        ctx.strokeStyle = this.flashColor;
        ctx.lineWidth = 14;
        ctx.strokeRect(0, 0, this.cssWidth, this.cssHeight);
        ctx.restore();
      }

      ctx.restore();
    }

    _drawField(ctx, cam) {
      if (cam.isPunt) {
        this._drawPuntField(ctx, cam);
        return;
      }

      const leftEdge = cam.worldToScreen(-FIELD_HALF_W, 0).x;
      const rightEdge = cam.worldToScreen(FIELD_HALF_W, 0).x;
      const fieldW = rightEdge - leftEdge;

      const backEzY = cam.worldToScreen(0, 0).y;
      const goalLineY = cam.worldToScreen(0, END_ZONE_DEPTH).y;
      const bottomY = cam.worldToScreen(0, this.kickYards + 14).y;

      // Subtle green-tinted end zone (matches qbGame Drill end zone)
      ctx.fillStyle = 'rgba(34, 197, 94, 0.10)';
      ctx.fillRect(leftEdge, backEzY, fieldW, goalLineY - backEzY);

      // End zone label
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.font = `900 ${Math.max(12, Math.round(cam.scale * 3.4))}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('END ZONE', (leftEdge + rightEdge) / 2, (backEzY + goalLineY) / 2);
      ctx.restore();

      // Yard lines every 5 yards from goal line (y=10) down past the kicker
      const maxYardDraw = Math.ceil((this.kickYards + 12) / 5) * 5;
      for (let wy = END_ZONE_DEPTH; wy <= maxYardDraw; wy += 5) {
        const py = cam.worldToScreen(0, wy).y;
        const fieldYd = wy - END_ZONE_DEPTH; // 0 = Goal line, 10 = 10-yd line, ..., 50 = 50-yd line
        const isGoal = fieldYd === 0;
        const isMajor = fieldYd % 10 === 0;

        ctx.strokeStyle = isGoal
          ? 'rgba(255, 255, 255, 0.82)'
          : isMajor
          ? 'rgba(255, 255, 255, 0.28)'
          : 'rgba(255, 255, 255, 0.13)';
        ctx.lineWidth = isGoal ? 2.4 : isMajor ? 1.4 : 1;

        ctx.beginPath();
        ctx.moveTo(leftEdge, py);
        ctx.lineTo(rightEdge, py);
        ctx.stroke();

        // Yard numbers on 10-yard lines
        if (isMajor && fieldYd > 0 && fieldYd <= 90) {
          const displayNum = fieldYd <= 50 ? fieldYd : 100 - fieldYd;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.font = `800 ${Math.max(9, Math.round(cam.scale * 1.75))}px system-ui, sans-serif`;
          ctx.textBaseline = 'middle';
          const numInset = Math.min(fieldW * 0.16, cam.scale * 7.5);
          ctx.textAlign = 'left';
          ctx.fillText(String(displayNum), leftEdge + numInset, py - 1);
          ctx.textAlign = 'right';
          ctx.fillText(String(displayNum), rightEdge - numInset, py - 1);
        }
      }

      // Hash marks every 1 yard
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      const hashLen = Math.max(2.5, cam.scale * 0.45);
      const lx = cam.worldToScreen(-HASH_HALF_W, 0).x;
      const rx = cam.worldToScreen(HASH_HALF_W, 0).x;
      for (let wy = END_ZONE_DEPTH + 1; wy <= maxYardDraw; wy += 1) {
        if (wy % 5 === 0) continue;
        const py = cam.worldToScreen(0, wy).y;
        ctx.beginPath();
        ctx.moveTo(lx - hashLen, py);
        ctx.lineTo(lx + hashLen, py);
        ctx.moveTo(rx - hashLen, py);
        ctx.lineTo(rx + hashLen, py);
        ctx.stroke();
      }

      // Back end line & sidelines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(leftEdge, backEzY);
      ctx.lineTo(rightEdge, backEzY);
      ctx.moveTo(leftEdge, backEzY);
      ctx.lineTo(leftEdge, bottomY);
      ctx.moveTo(rightEdge, backEzY);
      ctx.lineTo(rightEdge, bottomY);
      ctx.stroke();

      // Subtle dashed LOS line (7 yards ahead of holder)
      const losY = cam.worldToScreen(0, this.kickYards - 7).y;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(leftEdge, losY);
      ctx.lineTo(rightEdge, losY);
      ctx.stroke();
      ctx.restore();
    }

    _drawPuntField(ctx, cam) {
      const leftEdge = cam.worldToScreen(-FIELD_HALF_W, 0).x;
      const rightEdge = cam.worldToScreen(FIELD_HALF_W, 0).x;
      const fieldW = rightEdge - leftEdge;
      const topY = cam.worldToScreen(0, Math.min(110, cam.viewTopYard)).y;
      const botY = cam.worldToScreen(0, Math.max(-10, cam.viewBotYard)).y;

      // Opponent end zone (100..110) — only drawn if in view!
      if (cam.viewTopYard > 100) {
        const ezBackY = cam.worldToScreen(0, Math.min(110, cam.viewTopYard)).y;
        const oppGoalY = cam.worldToScreen(0, 100).y;
        ctx.fillStyle = 'rgba(34, 197, 94, 0.10)';
        ctx.fillRect(leftEdge, ezBackY, fieldW, oppGoalY - ezBackY);
        if (cam.viewTopYard >= 104) {
          ctx.save();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.font = `900 ${Math.max(11, Math.round(cam.scale * 3.0))}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('END ZONE', (leftEdge + rightEdge) / 2, (ezBackY + oppGoalY) / 2);
          ctx.restore();
        }
      }

      // Own end zone (-10..0) — only drawn if punting backed up near own goal line!
      if (cam.viewBotYard < 0) {
        const ownGoalY = cam.worldToScreen(0, 0).y;
        const ownBackY = cam.worldToScreen(0, Math.max(-10, cam.viewBotYard)).y;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.fillRect(leftEdge, ownGoalY, fieldW, ownBackY - ownGoalY);
        if (cam.viewBotYard <= -4) {
          ctx.save();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
          ctx.font = `900 ${Math.max(10, Math.round(cam.scale * 2.6))}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('OWN END ZONE', (leftEdge + rightEdge) / 2, (ownGoalY + ownBackY) / 2);
          ctx.restore();
        }
      }

      // Yard lines every 5 yards across true field coordinates (0..100)
      const minLine = Math.max(0, Math.ceil(cam.viewBotYard / 5) * 5);
      const maxLine = Math.min(100, Math.floor(cam.viewTopYard / 5) * 5);
      for (let yd = minLine; yd <= maxLine; yd += 5) {
        const py = cam.worldToScreen(0, yd).y;
        const isGoal = yd === 0 || yd === 100;
        const isFifty = yd === 50;
        const isMajor = yd % 10 === 0;

        ctx.strokeStyle = isGoal
          ? 'rgba(255, 255, 255, 0.82)'
          : isFifty
          ? 'rgba(255, 255, 255, 0.44)'
          : isMajor
          ? 'rgba(255, 255, 255, 0.28)'
          : 'rgba(255, 255, 255, 0.13)';
        ctx.lineWidth = isGoal ? 2.4 : isFifty ? 1.8 : isMajor ? 1.4 : 1;

        ctx.beginPath();
        ctx.moveTo(leftEdge, py);
        ctx.lineTo(rightEdge, py);
        ctx.stroke();

        if (isMajor && yd > 0 && yd < 100) {
          const displayNum = yd <= 50 ? yd : 100 - yd;
          ctx.fillStyle = isFifty ? 'rgba(255, 255, 255, 0.34)' : 'rgba(255, 255, 255, 0.22)';
          ctx.font = `800 ${Math.max(9, Math.round(cam.scale * 1.75))}px system-ui, sans-serif`;
          ctx.textBaseline = 'middle';
          const numInset = Math.min(fieldW * 0.16, cam.scale * 7.5);
          ctx.textAlign = 'left';
          ctx.fillText(String(displayNum), leftEdge + numInset, py - 1);
          ctx.textAlign = 'right';
          ctx.fillText(String(displayNum), rightEdge - numInset, py - 1);
        }
      }

      // Hash marks every 1 yard inside playable field (1..99)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      const hashLen = Math.max(2.5, cam.scale * 0.45);
      const lx = cam.worldToScreen(-HASH_HALF_W, 0).x;
      const rx = cam.worldToScreen(HASH_HALF_W, 0).x;
      const minHash = Math.max(1, Math.ceil(cam.viewBotYard));
      const maxHash = Math.min(99, Math.floor(cam.viewTopYard));
      for (let yd = minHash; yd <= maxHash; yd += 1) {
        if (yd % 5 === 0) continue;
        const py = cam.worldToScreen(0, yd).y;
        ctx.beginPath();
        ctx.moveTo(lx - hashLen, py);
        ctx.lineTo(lx + hashLen, py);
        ctx.moveTo(rx - hashLen, py);
        ctx.lineTo(rx + hashLen, py);
        ctx.stroke();
      }

      // Sidelines & end lines (only draw back end lines if visible)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(leftEdge, topY);
      ctx.lineTo(leftEdge, botY);
      ctx.moveTo(rightEdge, topY);
      ctx.lineTo(rightEdge, botY);
      if (cam.viewTopYard >= 110) {
        const oppBackY = cam.worldToScreen(0, 110).y;
        ctx.moveTo(leftEdge, oppBackY);
        ctx.lineTo(rightEdge, oppBackY);
      }
      if (cam.viewBotYard <= -10) {
        const ownBackY = cam.worldToScreen(0, -10).y;
        ctx.moveTo(leftEdge, ownBackY);
        ctx.lineTo(rightEdge, ownBackY);
      }
      ctx.stroke();

      // Blue dashed Line of Scrimmage at actual yardLine
      const losY = cam.worldToScreen(0, cam.losYard).y;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(leftEdge, losY);
      ctx.lineTo(rightEdge, losY);
      ctx.stroke();
      ctx.restore();
    }

    _drawGoalposts(ctx, cam) {
      const leftBase = cam.worldToScreen(-UPRIGHT_HALF_W, 0);
      const rightBase = cam.worldToScreen(UPRIGHT_HALF_W, 0);
      const centerBase = cam.worldToScreen(0, 0);

      // Slight perspective lift for the crossbar & uprights so they read cleanly in 3D
      const postLift = Math.max(8, cam.scale * 1.45);
      const uprightH = Math.max(24, cam.scale * 4.4);

      const crossY = centerBase.y - postLift;
      const topY = crossY - uprightH;

      const isGoodFlash = this.phase === 'RESULT_GOOD' || this.phase === 'VICTORY';
      const isDoink = this.doinkFlash > 0;
      const postColor = isDoink ? '#ffffff' : isGoodFlash ? '#4ade80' : '#eab308';

      ctx.save();
      // Subtle glow behind goalposts
      ctx.shadowColor = isGoodFlash
        ? 'rgba(34, 197, 94, 0.65)'
        : 'rgba(234, 179, 8, 0.45)';
      ctx.shadowBlur = isGoodFlash || isDoink ? 16 : 8;

      // Ground shadow under crossbar
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(leftBase.x, centerBase.y);
      ctx.lineTo(rightBase.x, centerBase.y);
      ctx.stroke();

      // Center stanchion post
      ctx.strokeStyle = postColor;
      ctx.lineWidth = Math.max(3, cam.scale * 0.36);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(centerBase.x, centerBase.y);
      ctx.lineTo(centerBase.x, crossY);
      ctx.stroke();

      // Crossbar
      ctx.lineWidth = Math.max(3.2, cam.scale * 0.38);
      ctx.beginPath();
      ctx.moveTo(leftBase.x, crossY);
      ctx.lineTo(rightBase.x, crossY);
      ctx.stroke();

      // Left & Right Uprights
      ctx.lineWidth = Math.max(3, cam.scale * 0.34);
      ctx.beginPath();
      ctx.moveTo(leftBase.x, crossY);
      ctx.lineTo(leftBase.x, topY);
      ctx.moveTo(rightBase.x, crossY);
      ctx.lineTo(rightBase.x, topY);
      ctx.stroke();

      // Little wind ribbons at the tips of the uprights
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(leftBase.x, topY);
      ctx.lineTo(leftBase.x + 5, topY + 3);
      ctx.moveTo(rightBase.x, topY);
      ctx.lineTo(rightBase.x + 5, topY + 3);
      ctx.stroke();

      ctx.restore();
    }

    _drawCirclePlayer(ctx, cam, wx, wy, radiusYds, fill, stroke, label) {
      const p = cam.worldToScreen(wx, wy);
      const r = Math.max(4.5, radiusYds * cam.scale);

      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = stroke;
      ctx.stroke();

      if (label && r >= 6) {
        ctx.fillStyle = fill === '#ffffff' ? '#000000' : '#ffffff';
        ctx.font = `900 ${Math.max(8, Math.round(r * 1.15))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, p.x, p.y + 0.5);
      }
      ctx.restore();
    }

    _drawPlayers(ctx, cam) {
      if (cam.isPunt) {
        const losY = cam.losYard;
        const punterY = cam.punterYard;
        const rush = this.rushProgress;

        // 7 Punt-protection O-line + 1 personal protector (upback) — NO holder
        const oLine = [
          { x: 0, y: losY - 0.6 },
          { x: -1.7, y: losY - 0.75 },
          { x: 1.7, y: losY - 0.75 },
          { x: -3.5, y: losY - 1.0 },
          { x: 3.5, y: losY - 1.0 },
          { x: -5.4, y: losY - 1.5 },
          { x: 5.4, y: losY - 1.5 },
          { x: 2.0, y: losY - 5.0 }, // Personal protector (upback)
        ];
        for (const ol of oLine) {
          this._drawCirclePlayer(ctx, cam, ol.x, ol.y - rush * 0.55, 0.72, '#ffffff', '#000000', '');
        }

        // 6 Defensive punt rushers across LOS
        const dLine = [
          { x: -0.9, y: losY + 0.9, dx: 0.1, dy: -1.4 },
          { x: 0.9, y: losY + 0.9, dx: -0.1, dy: -1.4 },
          { x: -2.7, y: losY + 0.95, dx: 0.25, dy: -1.7 },
          { x: 2.7, y: losY + 0.95, dx: -0.25, dy: -1.7 },
          { x: -5.6, y: losY + 1.1, dx: 1.3, dy: -3.6 },
          { x: 5.6, y: losY + 1.1, dx: -1.3, dy: -3.6 },
        ];
        for (const dl of dLine) {
          this._drawCirclePlayer(
            ctx,
            cam,
            dl.x + dl.dx * rush,
            dl.y + dl.dy * rush,
            0.7,
            '#18181b',
            'rgba(239, 68, 68, 0.78)',
            ''
          );
        }

        // Punter steps forward to punt the ball out of his hands
        const t = clamp(this.kickAnim, 0, 1);
        const ease = t * t;
        const py = punterY + ease * 2.2;
        this._drawCirclePlayer(ctx, cam, 0, py, 0.92, '#ffffff', '#38bdf8', 'P');
        return;
      }

      const losY = this.kickYards - 7.0;
      const rush = this.rushProgress;

      // 7 Offensive Line blockers (little white circles)
      const oLine = [
        { x: 0, y: losY + 0.55 },
        { x: -1.7, y: losY + 0.7 },
        { x: 1.7, y: losY + 0.7 },
        { x: -3.4, y: losY + 0.95 },
        { x: 3.4, y: losY + 0.95 },
        { x: -5.1, y: losY + 1.55 },
        { x: 5.1, y: losY + 1.55 },
      ];
      for (const ol of oLine) {
        // Subtle brace backward on rush
        this._drawCirclePlayer(ctx, cam, ol.x, ol.y + rush * 0.45, 0.72, '#ffffff', '#000000', '');
      }

      // 6 Defensive rushers (subtle red-outlined dark circles across LOS)
      const dLine = [
        { x: -0.9, y: losY - 0.9, dx: 0.1, dy: 1.2 },
        { x: 0.9, y: losY - 0.9, dx: -0.1, dy: 1.2 },
        { x: -2.6, y: losY - 0.95, dx: 0.25, dy: 1.4 },
        { x: 2.6, y: losY - 0.95, dx: -0.25, dy: 1.4 },
        { x: -5.4, y: losY - 1.1, dx: 1.2, dy: 3.4 },
        { x: 5.4, y: losY - 1.1, dx: -1.2, dy: 3.4 },
      ];
      for (const dl of dLine) {
        this._drawCirclePlayer(
          ctx,
          cam,
          dl.x + dl.dx * rush,
          dl.y + dl.dy * rush,
          0.7,
          '#18181b',
          'rgba(239, 68, 68, 0.78)',
          ''
        );
      }

      // Holder circle kneeling right beside the ball
      this._drawCirclePlayer(ctx, cam, 1.35, this.kickYards + 0.35, 0.78, '#ffffff', '#000000', 'H');

      // Kicker circle runs up to strike the ball when CONTACT is hit
      const startKx = -2.25;
      const startKy = this.kickYards + 3.4;
      const strikeKx = -0.35;
      const strikeKy = this.kickYards + 0.45;
      const t = clamp(this.kickAnim, 0, 1);
      // Ease-in sprint into the ball
      const ease = t * t;
      const kx = startKx + (strikeKx - startKx) * ease;
      const ky = startKy + (strikeKy - startKy) * ease;

      this._drawCirclePlayer(ctx, cam, kx, ky, 0.88, '#ffffff', '#38bdf8', 'K');
    }

    _drawAimArrow(ctx, cam) {
      const origin = cam.worldToScreen(0, this.kickYards);
      const angleRad = (this.aimOffset * MAX_AIM_ANGLE_DEG * Math.PI) / 180;

      // Arrow length scales nicely with field view
      const arrowLenPx = clamp(cam.scale * Math.min(13.5, this.kickYards * 0.45), 54, 130);
      const tipX = origin.x + Math.sin(angleRad) * arrowLenPx;
      const tipY = origin.y - Math.cos(angleRad) * arrowLenPx;

      // Color reflects how centered the arrow is
      const absOff = Math.abs(this.aimOffset);
      const arrowColor =
        absOff <= 0.12
          ? '#22c55e'
          : absOff <= 0.36
          ? '#eab308'
          : '#ef4444';

      ctx.save();

      // Subtle sweep arc guide showing the left-to-right range
      const maxRad = (MAX_AIM_ANGLE_DEG * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, arrowLenPx * 0.86, -Math.PI / 2 - maxRad, -Math.PI / 2 + maxRad);
      ctx.stroke();

      // Center tick on the arc
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y - arrowLenPx * 0.78);
      ctx.lineTo(origin.x, origin.y - arrowLenPx * 0.96);
      ctx.stroke();

      // Faint aim sightline extending toward uprights
      ctx.strokeStyle = this.aimLocked
        ? 'rgba(255, 255, 255, 0.24)'
        : 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(
        origin.x + Math.sin(angleRad) * (this.kickYards * cam.scale),
        origin.y - Math.cos(angleRad) * (this.kickYards * cam.scale)
      );
      ctx.stroke();
      ctx.setLineDash([]);

      // Main arrow shaft
      ctx.strokeStyle = arrowColor;
      ctx.lineWidth = this.aimLocked ? 4 : 3.5;
      ctx.lineCap = 'round';
      ctx.shadowColor = arrowColor;
      ctx.shadowBlur = this.aimLocked ? 12 : 6;
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Arrowhead
      const headLen = 11;
      const dirAngle = Math.atan2(tipY - origin.y, tipX - origin.x);
      ctx.fillStyle = arrowColor;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(
        tipX - headLen * Math.cos(dirAngle - 0.45),
        tipY - headLen * Math.sin(dirAngle - 0.45)
      );
      ctx.lineTo(
        tipX - headLen * Math.cos(dirAngle + 0.45),
        tipY - headLen * Math.sin(dirAngle + 0.45)
      );
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawBallOnTee(ctx, cam) {
      let p;
      if (cam.isPunt) {
        const t = clamp(this.kickAnim, 0, 1);
        const ease = t * t;
        p = cam.worldToScreen(0.55, cam.punterYard + 0.85 + ease * 2.2);
      } else {
        p = cam.worldToScreen(0, this.kickYards);
      }
      const rx = Math.max(3.2, cam.scale * 0.36);
      const ry = Math.max(5.0, cam.scale * 0.56);

      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _drawFlightBall(ctx, cam, f) {
      // Draw arc trail
      if (f.trail.length > 1) {
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < f.trail.length; i++) {
          const pt = f.trail[i];
          const sp = cam.worldToScreen(pt.x, pt.y);
          const lift = pt.z * Math.max(0.55, cam.scale * 0.14);
          if (i === 0) ctx.moveTo(sp.x, sp.y - lift);
          else ctx.lineTo(sp.x, sp.y - lift);
        }
        ctx.strokeStyle =
          f.evaluated && f.outcome === 'GOOD'
            ? 'rgba(34, 197, 94, 0.65)'
            : f.evaluated
            ? 'rgba(239, 68, 68, 0.55)'
            : 'rgba(255, 255, 255, 0.42)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }

      const ground = cam.worldToScreen(f.x, f.y);
      const heightLift = f.z * Math.max(0.55, cam.scale * 0.14);
      const ballY = ground.y - heightLift;

      // Ground shadow
      const shadowScale = clamp(1 - f.z / 75, 0.35, 1);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.ellipse(
        ground.x,
        ground.y,
        Math.max(2.5, cam.scale * 0.42 * shadowScale),
        Math.max(1.8, cam.scale * 0.24 * shadowScale),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // 3D-scaled spinning football
      const sizeBoost = 1 + (f.z / 42) * 0.65;
      const rx = Math.max(3.4, cam.scale * 0.36 * sizeBoost);
      const ry = Math.max(5.4, cam.scale * 0.58 * sizeBoost);
      const spin = f.elapsed * 14;

      ctx.translate(ground.x, ballY);
      ctx.rotate(f.launchAngleRad + Math.sin(spin) * 0.18);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle laces
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.35);
      ctx.lineTo(0, ry * 0.35);
      ctx.stroke();
      ctx.restore();
    }

    _drawWindBadge(ctx, wind) {
      const x = 12;
      const y = 12;
      const w = 104;
      const h = 34;
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);

      // Arrow showing wind direction (world: +cos = right, +sin = upfield/-screenY)
      const cx = x + 20;
      const cy = y + h / 2;
      const r = 9;
      const dx = Math.cos(wind.angle) * r;
      const dy = -Math.sin(wind.angle) * r;
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - dx * 0.7, cy - dy * 0.7);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();
      const ang = Math.atan2(dy, dx);
      ctx.beginPath();
      ctx.moveTo(cx + dx, cy + dy);
      ctx.lineTo(cx + dx - 5 * Math.cos(ang - 0.5), cy + dy - 5 * Math.sin(ang - 0.5));
      ctx.lineTo(cx + dx - 5 * Math.cos(ang + 0.5), cy + dy - 5 * Math.sin(ang + 0.5));
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(wind.mph)} MPH`, x + 38, cy);
      ctx.restore();
    }
  }

  global.QBFG = {
    FgMinigame,
  };
})(window);
