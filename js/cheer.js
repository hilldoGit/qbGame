(function (global) {
  'use strict';

  const STORAGE_KEY_BEST = 'qbGame.cheerBest';
  const INPUT_TIMEOUT_MS = 3000;
  const BASE_HOLD_MS = 520;
  const BASE_GAP_MS = 160;

  const SQUAD = [
    { id: 'go',    label: 'GO!',    color: '#22c55e', accent: '#86efac', hair: 'ponytail', key: '1', sadWord: 'AWW...' },
    { id: 'fight', label: 'FIGHT!', color: '#ef4444', accent: '#fca5a5', hair: 'puffs',    key: '2', sadWord: 'NOO!' },
    { id: 'win',   label: 'WIN!',   color: '#eab308', accent: '#fde047', hair: 'bob',      key: '3', sadWord: 'OOF...' },
    { id: 'team',  label: 'TEAM!',  color: '#38bdf8', accent: '#7dd3fc', hair: 'spiky',    key: '4', sadWord: 'SIGH...' },
    { id: 'score', label: 'SCORE!', color: '#c084fc', accent: '#e9d5ff', hair: 'braid',    key: '5', sadWord: 'YIKES' },
  ];

  function buildHairSvg(style, color) {
    switch (style) {
      case 'ponytail':
        return `
          <path d="M56 18 C67 14 74 26 69 37 C66 32 62 28 57 27 Z" fill="${color}" opacity="0.92"/>
          <circle cx="57" cy="20" r="3.2" fill="#ffffff"/>
        `;
      case 'puffs':
        return `
          <circle cx="31" cy="19" r="7.5" fill="${color}" opacity="0.92"/>
          <circle cx="59" cy="19" r="7.5" fill="${color}" opacity="0.92"/>
        `;
      case 'bob':
        return `
          <path d="M31 27 C31 15 59 15 59 27 L61 36 L55 35 L55 26 C50 22 40 22 35 26 L35 35 L29 36 Z" fill="${color}" opacity="0.92"/>
        `;
      case 'spiky':
        return `
          <path d="M34 22 L38 11 L43 19 L47 9 L51 19 L57 12 L56 23 Z" fill="${color}" opacity="0.92"/>
        `;
      case 'braid':
      default:
        return `
          <path d="M33 21 C36 14 54 14 57 21 Z" fill="${color}" opacity="0.92"/>
          <circle cx="31" cy="30" r="4.2" fill="${color}" opacity="0.9"/>
          <circle cx="29" cy="38" r="3.6" fill="${color}" opacity="0.85"/>
          <circle cx="28" cy="45" r="2.8" fill="#ffffff" opacity="0.9"/>
        `;
    }
  }

  function buildCheerleaderSvg(member) {
    const hairSvg = buildHairSvg(member.hair, member.color);
    return `
      <svg class="cheer-svg" viewBox="0 0 90 120" width="90" height="120" aria-hidden="true">
        <!-- Shadow on turf -->
        <ellipse class="cheer-shadow" cx="45" cy="113" rx="22" ry="4.5" fill="rgba(255,255,255,0.14)"/>

        <g class="cheer-figure">
          <!-- Hair back / silhouette -->
          ${hairSvg}

          <!-- Legs -->
          <line x1="39" y1="86" x2="36" y2="108" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round"/>
          <line x1="51" y1="86" x2="54" y2="108" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round"/>
          <!-- Sneakers -->
          <line x1="33" y1="109" x2="39" y2="109" stroke="${member.color}" stroke-width="4" stroke-linecap="round"/>
          <line x1="51" y1="109" x2="57" y2="109" stroke="${member.color}" stroke-width="4" stroke-linecap="round"/>

          <!-- Cheer uniform top + pleated skirt -->
          <path d="M35 44 L55 44 L53 66 L37 66 Z" fill="${member.color}" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"/>
          <path d="M37 52 L45 58 L53 52" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M36 66 L54 66 L61 87 L29 87 Z" fill="#111111" stroke="${member.color}" stroke-width="2" stroke-linejoin="round"/>
          <line x1="41" y1="67" x2="38" y2="86" stroke="${member.color}" stroke-width="1.4" opacity="0.65"/>
          <line x1="49" y1="67" x2="52" y2="86" stroke="${member.color}" stroke-width="1.4" opacity="0.65"/>

          <!-- Head -->
          <circle cx="45" cy="29" r="11.5" fill="#ffffff"/>
          <!-- Happy face -->
          <g class="cheer-face-happy">
            <circle cx="41" cy="28" r="1.5" fill="#000000"/>
            <circle cx="49" cy="28" r="1.5" fill="#000000"/>
            <path d="M40.5 33 Q45 37 49.5 33" fill="none" stroke="#000000" stroke-width="1.7" stroke-linecap="round"/>
          </g>
          <!-- Disappointed face -->
          <g class="cheer-face-sad">
            <line x1="38.5" y1="25.5" x2="43" y2="24" stroke="#000000" stroke-width="1.4" stroke-linecap="round"/>
            <line x1="51.5" y1="25.5" x2="47" y2="24" stroke="#000000" stroke-width="1.4" stroke-linecap="round"/>
            <circle cx="41" cy="28.5" r="1.4" fill="#000000"/>
            <circle cx="49" cy="28.5" r="1.4" fill="#000000"/>
            <path d="M40.5 35.5 Q45 31.5 49.5 35.5" fill="none" stroke="#000000" stroke-width="1.7" stroke-linecap="round"/>
          </g>

          <!-- Arms DOWN (idle with pom-poms) -->
          <g class="cheer-arms-down">
            <path d="M35 47 L22 61 L25 68" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M55 47 L68 61 L65 68" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
            <!-- Pom-poms -->
            <g fill="${member.color}" stroke="#ffffff" stroke-width="1">
              <circle cx="24" cy="70" r="7.5"/>
              <circle cx="66" cy="70" r="7.5"/>
            </g>
            <g stroke="${member.accent}" stroke-width="1.4" stroke-linecap="round">
              <line x1="19" y1="66" x2="29" y2="74"/>
              <line x1="29" y1="66" x2="19" y2="74"/>
              <line x1="61" y1="66" x2="71" y2="74"/>
              <line x1="71" y1="66" x2="61" y2="74"/>
            </g>
          </g>

          <!-- Arms SAD (slumped shoulders, droopy pom-poms hanging low) -->
          <g class="cheer-arms-sad">
            <path d="M35 48 L29 69 L28 84" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M55 48 L61 69 L62 84" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
            <g fill="${member.color}" stroke="#ffffff" stroke-width="1" opacity="0.72">
              <circle cx="27" cy="88" r="6.8"/>
              <circle cx="63" cy="88" r="6.8"/>
            </g>
          </g>

          <!-- Arms UP (holding the sign overhead!) -->
          <g class="cheer-arms-up">
            <path d="M35 46 L25 25 L31 6" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M55 46 L65 25 L59 6" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
            <!-- Hands gripping sign posts -->
            <circle cx="31" cy="6" r="3.4" fill="${member.color}" stroke="#ffffff" stroke-width="1.4"/>
            <circle cx="59" cy="6" r="3.4" fill="${member.color}" stroke="#ffffff" stroke-width="1.4"/>
          </g>
        </g>
      </svg>
    `;
  }

  class CheerMinigame {
    constructor({ audio, onExit }) {
      this.audio = audio;
      this.onExit = onExit;

      this.overlayEl = document.getElementById('cheer-overlay');
      this.roundEl = document.getElementById('cheer-round');
      this.speedEl = document.getElementById('cheer-speed');
      this.bestEl = document.getElementById('cheer-best');
      this.statusEl = document.getElementById('cheer-status');
      this.progressEl = document.getElementById('cheer-progress');
      this.timerWrapEl = document.getElementById('cheer-timer-wrap');
      this.timerFillEl = document.getElementById('cheer-timer-fill');
      this.timerValueEl = document.getElementById('cheer-timer-value');
      this.squadEl = document.getElementById('cheer-squad');
      this.resultBarEl = document.getElementById('cheer-result-bar');
      this.resultTextEl = document.getElementById('cheer-result-text');
      this.playAgainBtn = document.getElementById('cheer-play-again-btn');
      this.backMenuBtn = document.getElementById('cheer-menu-btn');
      this.closeBtn = document.getElementById('cheer-close-btn');

      this.phase = 'IDLE'; // IDLE | SHOWING | INPUT | ROUND_CLEAR | GAME_OVER
      this.sequence = [];
      this.inputIndex = 0;
      this.roundsCompleted = 0;
      this.bestScore = this._loadBest();
      this._timers = new Set();
      this._memberActiveTimers = new Map();
      this._memberButtons = [];
      this._inputDeadline = 0;
      this._inputRafId = null;
      this._lastTickBucket = null;

      this._buildSquadUI();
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

    _saveBest(score) {
      if (score <= this.bestScore) return;
      this.bestScore = score;
      try {
        global.localStorage.setItem(STORAGE_KEY_BEST, String(score));
      } catch (_) {
        // Ignore storage errors
      }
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
      this._memberActiveTimers.clear();
      this._stopInputTimer();
    }

    _getSpeedMultiplier(len) {
      const n = Math.max(1, len || this.sequence.length || 1);
      // Noticeable ramp: 1.0x -> 1.16x -> 1.32x ... up to 3.1x
      return Math.min(3.1, 1 + (n - 1) * 0.16);
    }

    _startInputTimer() {
      this._stopInputTimer();
      this._inputDeadline = performance.now() + INPUT_TIMEOUT_MS;
      this._lastTickBucket = 3;
      if (this.timerWrapEl) {
        this.timerWrapEl.classList.add('is-running');
        this.timerWrapEl.classList.remove('is-warn', 'is-urgent');
      }
      this._updateTimerUI(INPUT_TIMEOUT_MS);

      const tick = (now) => {
        if (this.phase !== 'INPUT') {
          this._inputRafId = null;
          return;
        }
        const remainingMs = Math.max(0, this._inputDeadline - now);
        this._updateTimerUI(remainingMs);

        // Audible countdown ticks at 2.0s, 1.0s, and 0.5s
        const bucket =
          remainingMs <= 500 ? 0.5 : remainingMs <= 1000 ? 1 : remainingMs <= 2000 ? 2 : 3;
        if (bucket < this._lastTickBucket && remainingMs > 0) {
          this._lastTickBucket = bucket;
          if (this.audio && typeof this.audio.playTick === 'function') {
            this.audio.playTick(bucket <= 1);
          }
        }

        if (remainingMs <= 0) {
          this._inputRafId = null;
          this._triggerGameOver({
            reason: 'timeout',
            expectedIdx: this.sequence[this.inputIndex],
          });
          return;
        }

        this._inputRafId = global.requestAnimationFrame(tick);
      };

      this._inputRafId = global.requestAnimationFrame(tick);
    }

    _stopInputTimer() {
      if (this._inputRafId !== null) {
        global.cancelAnimationFrame(this._inputRafId);
        this._inputRafId = null;
      }
      if (this.timerWrapEl) {
        this.timerWrapEl.classList.remove('is-running', 'is-warn', 'is-urgent');
      }
    }

    _updateTimerUI(remainingMs) {
      const ratio = Math.max(0, Math.min(1, remainingMs / INPUT_TIMEOUT_MS));
      if (this.timerFillEl) {
        this.timerFillEl.style.width = `${(ratio * 100).toFixed(1)}%`;
      }
      if (this.timerValueEl) {
        this.timerValueEl.textContent = `${(remainingMs / 1000).toFixed(1)}s`;
      }
      if (this.timerWrapEl) {
        this.timerWrapEl.classList.toggle('is-warn', remainingMs <= 1500 && remainingMs > 1000);
        this.timerWrapEl.classList.toggle('is-urgent', remainingMs <= 1000);
      }
    }

    _buildSquadUI() {
      if (!this.squadEl) return;
      this.squadEl.innerHTML = '';
      this._memberButtons = [];

      SQUAD.forEach((member, index) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cheer-member';
        btn.dataset.index = String(index);
        btn.dataset.cheerId = member.id;
        btn.style.setProperty('--cheer-color', member.color);
        btn.style.setProperty('--cheer-accent', member.accent);
        btn.setAttribute('aria-label', `Cheerleader ${member.label} (Key ${member.key})`);

        btn.innerHTML = `
          <div class="cheer-sad-bubble" aria-hidden="true">${member.sadWord}</div>
          <div class="cheer-sign-wrap">
            <div class="cheer-sign">
              <span class="cheer-sign-text">${member.label}</span>
            </div>
            <div class="cheer-sign-posts" aria-hidden="true">
              <span></span><span></span>
            </div>
          </div>
          <div class="cheer-body">
            ${buildCheerleaderSvg(member)}
          </div>
          <div class="cheer-tag">
            <span class="cheer-tag-word">${member.label}</span>
            <span class="cheer-tag-key">${member.key}</span>
          </div>
        `;

        btn.addEventListener('click', () => {
          this._handleMemberPick(index);
        });

        this.squadEl.appendChild(btn);
        this._memberButtons.push(btn);
      });
    }

    _bindEvents() {
      if (this.playAgainBtn) {
        this.playAgainBtn.addEventListener('click', () => {
          this.startGame();
        });
      }
      if (this.backMenuBtn) {
        this.backMenuBtn.addEventListener('click', () => {
          this.close();
        });
      }
      if (this.closeBtn) {
        this.closeBtn.addEventListener('click', () => {
          this.close();
        });
      }

      global.addEventListener('keydown', (e) => {
        if (!this.isActive()) return;

        if (e.code === 'Escape') {
          e.preventDefault();
          this.close();
          return;
        }

        if (this.phase === 'GAME_OVER' && (e.code === 'Space' || e.code === 'Enter' || e.key === 'r' || e.key === 'R')) {
          e.preventDefault();
          this.startGame();
          return;
        }

        if (this.phase === 'INPUT') {
          const idx = SQUAD.findIndex((m) => m.key === e.key);
          if (idx !== -1) {
            e.preventDefault();
            this._handleMemberPick(idx);
          }
        }
      });
    }

    open() {
      if (!this.overlayEl) return;
      this.overlayEl.classList.remove('hidden');
      this.startGame();
    }

    close() {
      this._clearTimers();
      this._clearMemberVisuals();
      this.phase = 'IDLE';
      if (this.overlayEl) {
        this.overlayEl.classList.add('hidden');
      }
      if (typeof this.onExit === 'function') {
        this.onExit();
      }
    }

    startGame() {
      this._clearTimers();
      this._clearMemberVisuals();
      this.sequence = [];
      this.inputIndex = 0;
      this.roundsCompleted = 0;
      if (this.resultBarEl) {
        this.resultBarEl.classList.add('hidden');
      }
      this._syncScoreboard();
      this._updateTimerUI(INPUT_TIMEOUT_MS);
      this._setStatus('GET READY...', 'neutral');
      this._setProgress('');
      this.phase = 'SHOWING';
      this._setInputLocked(true);

      this._schedule(() => {
        this._advanceRound();
      }, 420);
    }

    _advanceRound() {
      const nextIdx = Math.floor(Math.random() * SQUAD.length);
      this.sequence.push(nextIdx);
      this.inputIndex = 0;
      this.phase = 'SHOWING';
      this._stopInputTimer();
      this._updateTimerUI(INPUT_TIMEOUT_MS);
      this._setInputLocked(true);
      this._syncScoreboard();
      this._setStatus(`ROUND ${this.sequence.length} — WATCH THE SQUAD!`, 'watch');
      this._setProgress(`PATTERN LENGTH: ${this.sequence.length}`);

      this._playSequence();
    }

    _playSequence() {
      const len = this.sequence.length;
      const speedMult = this._getSpeedMultiplier(len);
      // Replay accelerates noticeably as the pattern grows longer
      const holdMs = Math.max(165, Math.round(BASE_HOLD_MS / speedMult));
      const gapMs = Math.max(55, Math.round(BASE_GAP_MS / speedMult));
      const stepMs = holdMs + gapMs;
      const leadInMs = Math.max(140, Math.round(240 / Math.sqrt(speedMult)));

      this.sequence.forEach((memberIdx, step) => {
        const startAt = leadInMs + step * stepMs;
        this._schedule(() => {
          this._activateMember(memberIdx, holdMs, speedMult);
        }, startAt);
      });

      const totalMs = leadInMs + len * stepMs + 60;
      this._schedule(() => {
        this.phase = 'INPUT';
        this._setInputLocked(false);
        this._setStatus('YOUR TURN! GO FAST!', 'input');
        this._updateInputProgress();
        this._startInputTimer();
      }, totalMs);
    }

    _activateMember(index, durationMs, speedMult = 1.0) {
      const btn = this._memberButtons[index];
      const member = SQUAD[index];
      if (!btn || !member) return;

      const prevTimer = this._memberActiveTimers.get(index);
      if (prevTimer) {
        global.clearTimeout(prevTimer);
        this._timers.delete(prevTimer);
      }

      // Retrigger animation cleanly if the same member fires back-to-back
      btn.classList.remove('is-active');
      void btn.offsetWidth;
      btn.classList.add('is-active');

      if (this.audio && typeof this.audio.playCheerWord === 'function') {
        this.audio.playCheerWord(member.id, speedMult);
      }

      const timerId = this._schedule(() => {
        this._memberActiveTimers.delete(index);
        btn.classList.remove('is-active');
      }, durationMs);
      this._memberActiveTimers.set(index, timerId);
    }

    _handleMemberPick(index) {
      if (this.phase !== 'INPUT') return;

      const expectedIdx = this.sequence[this.inputIndex];
      const isCorrect = index === expectedIdx;

      if (isCorrect) {
        const speedMult = this._getSpeedMultiplier(this.sequence.length);
        const feedbackMs = Math.max(190, Math.round(320 / Math.sqrt(speedMult)));
        this._activateMember(index, feedbackMs, Math.min(1.8, speedMult));
        this.inputIndex += 1;
        this._updateInputProgress();

        if (this.inputIndex >= this.sequence.length) {
          this._stopInputTimer();
          this.phase = 'ROUND_CLEAR';
          this._setInputLocked(true);
          this.roundsCompleted = this.sequence.length;
          this._saveBest(this.roundsCompleted);
          this._syncScoreboard();
          this._setStatus(`NICE! ROUND ${this.roundsCompleted} COMPLETE!`, 'success');

          this._schedule(() => {
            if (this.audio && typeof this.audio.playCheerRoundClear === 'function') {
              this.audio.playCheerRoundClear();
            }
          }, 210);

          this._schedule(() => {
            this._advanceRound();
          }, 760);
        } else {
          // Reset the 3-second urgency timer for the next selection!
          this._startInputTimer();
        }
      } else {
        this._triggerGameOver({
          reason: 'wrong',
          pickedIdx: index,
          expectedIdx,
        });
      }
    }

    _triggerGameOver({ reason, pickedIdx = null, expectedIdx }) {
      this._clearTimers();
      this.phase = 'GAME_OVER';
      this._setInputLocked(true);

      if (this.squadEl) {
        this.squadEl.classList.add('is-disappointed');
      }

      if (pickedIdx !== null && this._memberButtons[pickedIdx]) {
        this._memberButtons[pickedIdx].classList.add('is-wrong');
      }
      if (this._memberButtons[expectedIdx]) {
        this._memberButtons[expectedIdx].classList.add('is-expected');
      }

      if (this.audio && typeof this.audio.playCheerWrong === 'function') {
        this.audio.playCheerWrong();
      }

      const expectedWord = SQUAD[expectedIdx].label;
      if (reason === 'timeout') {
        this._updateTimerUI(0);
        this._setStatus(`TIME'S UP! EXPECTED "${expectedWord}"`, 'error');
        this._setProgress(`RAN OUT OF TIME ON STEP ${this.inputIndex + 1} OF ${this.sequence.length}`);
      } else {
        const pickedWord = SQUAD[pickedIdx].label;
        this._setStatus(`WRONG! EXPECTED "${expectedWord}"`, 'error');
        this._setProgress(`YOU CLICKED "${pickedWord}" ON STEP ${this.inputIndex + 1} OF ${this.sequence.length}`);
      }

      if (this.resultTextEl) {
        const plural = this.roundsCompleted === 1 ? 'ROUND' : 'ROUNDS';
        this.resultTextEl.textContent = `COMPLETED ${this.roundsCompleted} ${plural}  •  BEST: ${this.bestScore}`;
      }
      if (this.resultBarEl) {
        this.resultBarEl.classList.remove('hidden');
      }
    }

    _clearMemberVisuals() {
      if (this.squadEl) {
        this.squadEl.classList.remove('is-disappointed');
      }
      this._memberButtons.forEach((btn) => {
        btn.classList.remove('is-active', 'is-wrong', 'is-expected');
      });
    }

    _setInputLocked(locked) {
      if (!this.squadEl) return;
      this.squadEl.classList.toggle('is-locked', locked);
      this._memberButtons.forEach((btn) => {
        btn.disabled = locked;
      });
    }

    _syncScoreboard() {
      if (this.roundEl) {
        this.roundEl.textContent = String(Math.max(1, this.sequence.length));
      }
      if (this.speedEl) {
        this.speedEl.textContent = `${this._getSpeedMultiplier(this.sequence.length).toFixed(1)}×`;
      }
      if (this.bestEl) {
        this.bestEl.textContent = String(this.bestScore);
      }
    }

    _setStatus(text, tone) {
      if (!this.statusEl) return;
      this.statusEl.textContent = text;
      this.statusEl.dataset.tone = tone || 'neutral';
    }

    _setProgress(text) {
      if (!this.progressEl) return;
      this.progressEl.textContent = text;
    }

    _updateInputProgress() {
      this._setProgress(`STEP ${this.inputIndex} / ${this.sequence.length}`);
    }
  }

  global.QBCheer = {
    SQUAD,
    CheerMinigame,
  };
})(window);
