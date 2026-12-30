(function (global) {
  'use strict';

  const {
    FIELD,
    GAME,
    MODES,
    FULL_GAME,
    BALL,
    CATCH,
    SCORING,
    DEFENSE,
    DIFFICULTIES,
    WEATHER,
    ROUTE_LINES,
    COVERAGE_COLORS,
    SUPER_DEFENDERS,
    RUN_MODES,
    RPO,
    DEFAULT_QB,
    FORMATIONS,
    PLAYBOOK,
  } = global.QBConfig;

  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
  }

  function formatYardLine(yardLine) {
    const yd = Math.round(yardLine);
    if (yd === 50) return '50 YD';
    if (yd < 50) return `OWN ${yd}`;
    return `OPP ${100 - yd}`;
  }

  function formatDownDistance(down, yardsToGo, yardLine) {
    const ord = down === 1 ? '1ST' : down === 2 ? '2ND' : down === 3 ? '3RD' : '4TH';
    const isGoal = yardLine + yardsToGo >= GAME.DRILL_GOAL_LINE_YARD;
    const dist = isGoal ? 'GOAL' : String(Math.max(1, Math.round(yardsToGo)));
    return `${ord} & ${dist}`;
  }
  const { Quarterback, Receiver, Defender, Football, LaserRobot, clamp } = global.QBEntities;
  const { FieldRenderer } = global.QBRenderer;
  const { SoundEngine } = global.QBAudio;

  function formatNumber(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  function isPassAttemptType(type) {
    return (
      type === 'COMPLETE' ||
      type === 'INCOMPLETE' ||
      type === 'INTERCEPTION' ||
      type === 'KNOCKDOWN' ||
      type === 'LASER_DESTROYED'
    );
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  class PassingGame {
    constructor() {
      this.canvas = document.getElementById('field-canvas');
      this.hudTurnEl = document.getElementById('hud-turn');
      this.hudModeEl = document.getElementById('hud-mode');
      this.hudClockEl = document.getElementById('hud-clock');
      this.hudScoreEl = document.getElementById('hud-score');
      this.hudMenuBtn = document.getElementById('hud-menu-btn');
      this.hudSfxBtn = document.getElementById('hud-sfx-btn');
      this.hudFullscreenBtn = document.getElementById('hud-fullscreen-btn');
      this.mobileMenuSfxBtn = document.getElementById('mobile-menu-sfx-btn');
      this.mobileMenuFullscreenBtn = document.getElementById('mobile-menu-fullscreen-btn');
      this.mobilePauseSfxBtn = document.getElementById('mobile-pause-sfx-btn');
      this.mobilePauseFullscreenBtn = document.getElementById('mobile-pause-fullscreen-btn');
      this.hudAudibleBtn = document.getElementById('hud-audible-btn');
      this.hudFgBtn = document.getElementById('hud-fg-btn');
      this.hudSpikeBtn = document.getElementById('hud-spike-btn');
      this.hudKneelBtn = document.getElementById('hud-kneel-btn');
      this.hudRunBtn = document.getElementById('hud-run-btn');
      this.hudPumpBtn = document.getElementById('hud-pump-btn');
      this.mobileActionsEl = document.getElementById('mobile-actions');
      this.mobileAudibleBtn = document.getElementById('mobile-audible-btn');
      this.mobileFgBtn = document.getElementById('mobile-fg-btn');
      this.mobileSpikeBtn = document.getElementById('mobile-spike-btn');
      this.mobileKneelBtn = document.getElementById('mobile-kneel-btn');
      this.mobileRunBtn = document.getElementById('mobile-run-btn');
      this.mobilePumpBtn = document.getElementById('mobile-pump-btn');

      // Full Game UI elements
      this.resumeFullBoxEl = document.getElementById('resume-full-box');
      this.resumeFullSummaryEl = document.getElementById('resume-full-summary');
      this.resumeFullBtn = document.getElementById('resume-full-btn');
      this.discardFullBtn = document.getElementById('discard-full-btn');
      this.timeoutPopupEl = document.getElementById('timeout-popup');
      this.callTimeoutBtn = document.getElementById('call-timeout-btn');
      this.runClockBtn = document.getElementById('run-clock-btn');
      this.incompleteInfoWrapEl = document.getElementById('incomplete-info-wrap');
      this.incompleteInfoBtnEl = document.getElementById('incomplete-info-btn');
      this.incompleteInfoPopoverEl = document.getElementById('incomplete-info-popover');
      this.incompleteInfoTitleEl = document.getElementById('incomplete-info-title');
      this.incompleteInfoSummaryEl = document.getElementById('incomplete-info-summary');
      this.incompleteInfoRowsEl = document.getElementById('incomplete-info-rows');
      this.incompleteInfoCloseEl = document.getElementById('incomplete-info-close');
      this.decisionOverlayEl = document.getElementById('decision-overlay');
      this.decisionKickerEl = document.getElementById('decision-kicker');
      this.decisionTitleEl = document.getElementById('decision-title');
      this.decisionDescEl = document.getElementById('decision-desc');
      this.decisionActionsEl = document.getElementById('decision-actions');
      this.playCallOverlayEl = document.getElementById('playcall-overlay');
      this.playCallKickerEl = document.getElementById('playcall-kicker');
      this.playCallTitleEl = document.getElementById('playcall-title');
      this.playCallBackBtn = document.getElementById('playcall-back-btn');
      this.playCallFormationsViewEl = document.getElementById('playcall-formations-view');
      this.playCallFormationsGridEl = document.getElementById('playcall-formations-grid');
      this.playCallPlaysViewEl = document.getElementById('playcall-plays-view');
      this.playCallFormationNameEl = document.getElementById('playcall-formation-name');
      this.playCallPageLabelEl = document.getElementById('playcall-page-label');
      this.playCallSwipeAreaEl = document.getElementById('playcall-swipe-area');
      this.playCallPlaysGridEl = document.getElementById('playcall-plays-grid');
      this.playCallPrevBtn = document.getElementById('playcall-prev-btn');
      this.playCallDotsEl = document.getElementById('playcall-dots');
      this.playCallNextBtn = document.getElementById('playcall-next-btn');
      this.playCallTimeoutBtn = document.getElementById('playcall-timeout-btn');
      this.playCallKneelBtn = document.getElementById('playcall-kneel-btn');
      this._playCallState = {
        view: 'formations',
        formationId: null,
        plays: [],
        page: 0,
        totalPages: 1,
      };
      this.callOwnPlays = this._loadCallOwnPlaysPref();
      this.playPickCounts = this._loadPlayPickCounts();
      this.cpuDriveOverlayEl = document.getElementById('cpu-drive-overlay');
      this.cpuDriveTitleEl = document.getElementById('cpu-drive-title');
      this.cpuDriveScoreEl = document.getElementById('cpu-drive-score');
      this.cpuDriveClockEl = document.getElementById('cpu-drive-clock');
      this.cpuDriveGraphCanvas = document.getElementById('cpu-drive-graph');
      this.cpuDriveLogEl = document.getElementById('cpu-drive-log');
      this.cpuDriveSummaryEl = document.getElementById('cpu-drive-summary');
      this.cpuDriveTimeoutBtn = document.getElementById('cpu-drive-timeout-btn');
      this.cpuDriveSkipBtn = document.getElementById('cpu-drive-skip-btn');
      this.cpuDriveContinueBtn = document.getElementById('cpu-drive-continue-btn');
      this._cpuDriveTimer = null;
      this._activeCpuSim = null;

      // Menu elements
      this.menuOverlayEl = document.getElementById('menu-overlay');
      this.menuVersionEl = document.getElementById('menu-version');
      this.menuViews = {
        home: document.getElementById('menu-view-home'),
        quickplay: document.getElementById('menu-view-quickplay'),
        arcade: document.getElementById('menu-view-arcade'),
      };
      this._menuView = 'home';

      // Home Hub & Smart Continue Strip elements
      this.continueStripEl = document.getElementById('continue-strip');
      this.continueKickerEl = document.getElementById('continue-kicker');
      this.continueMoreBtn = document.getElementById('continue-more-btn');
      this.continuePrimaryEl = document.getElementById('continue-primary');
      this.continueOverflowEl = document.getElementById('continue-overflow');
      this._continueExpanded = false;
      this._onlineActiveItems =
        global.QBSupabase && typeof global.QBSupabase.getCachedOnlineActiveItems === 'function'
          ? global.QBSupabase.getCachedOnlineActiveItems() || []
          : [];
      this.badgeQuickplayEl = document.getElementById('badge-quickplay');
      this.badgeSeasonEl = document.getElementById('badge-season');
      this.badgeOnlineEl = document.getElementById('badge-online');
      this.badgeArcadeEl = document.getElementById('badge-arcade');
      this.openQuickplayBtn = document.getElementById('open-quickplay-btn');
      this.openOnlineBtn = document.getElementById('open-online-btn');
      this.openArcadeBtn = document.getElementById('open-arcade-btn');
      this.quickplayBackBtn = document.getElementById('quickplay-back-btn');
      this.arcadeBackBtn = document.getElementById('arcade-back-btn');

      // Settings modal elements
      this.settingsOverlayEl = document.getElementById('settings-overlay');
      this.openSettingsBtn = document.getElementById('open-settings-btn');
      this.closeSettingsBtn = document.getElementById('close-settings-btn');
      this.settingsSfxBtn = document.getElementById('settings-sfx-btn');
      this.settingsFullscreenBtn = document.getElementById('settings-fullscreen-btn');
      this.pauseSettingsBtn = document.getElementById('pause-settings-btn');

      this.playOptionsSummaryEl = document.getElementById('play-options-summary');
      this.modeButtons = Array.from(document.querySelectorAll('.mode-btn'));
      this.modeDescEl = document.getElementById('mode-desc');
      this.diffButtons = Array.from(document.querySelectorAll('.diff-btn'));
      this.diffDescEl = document.getElementById('difficulty-desc');
      this.weatherButtons = Array.from(document.querySelectorAll('.weather-btn'));
      this.weatherDescEl = document.getElementById('weather-desc');
      this.routeLinesButtons = Array.from(document.querySelectorAll('.routelines-btn'));
      this.routeLinesDescEl = document.getElementById('routelines-desc');
      this.coverageColorsButtons = Array.from(document.querySelectorAll('.coveragecolors-btn'));
      this.coverageColorsDescEl = document.getElementById('coveragecolors-desc');
      this.superDefButtons = Array.from(document.querySelectorAll('.superdef-btn'));
      this.superDefDescEl = document.getElementById('superdef-desc');
      this.playCallModeButtons = Array.from(document.querySelectorAll('.playcall-mode-btn'));
      this.playCallModeDescEl = document.getElementById('playcall-mode-desc');
      this.announcerModeButtons = Array.from(document.querySelectorAll('.announcer-mode-btn'));
      this.announcerModeDescEl = document.getElementById('announcer-mode-desc');
      this.crowdModeButtons = Array.from(document.querySelectorAll('.crowd-mode-btn'));
      this.crowdModeDescEl = document.getElementById('crowd-mode-desc');
      this.practiceSectionEl = document.getElementById('practice-section');
      this.practicePlaySelect = document.getElementById('practice-play-select');
      this.practiceCoverageSelect = document.getElementById('practice-coverage-select');
      this.practiceDiffButtons = Array.from(document.querySelectorAll('.practice-diff-btn'));
      this.selectedPracticeDifficulty = 'easy';
      this.startPracticeBtn = document.getElementById('start-practice-btn');
      this.startGameBtn = document.getElementById('start-game-btn');
      this.openCheerBtn = document.getElementById('open-cheer-btn');
      this.openFgBtn = document.getElementById('open-fg-btn');
      this.openPuntBtn = document.getElementById('open-punt-btn');

      // Pause screen elements
      this.pauseOverlayEl = document.getElementById('pause-overlay');
      this.pauseMetaEl = document.getElementById('pause-meta');
      this.pauseStatsEl = document.getElementById('pause-stats');
      this.pauseControlsBtn = document.getElementById('pause-controls-btn');
      this.pauseControlsPanelEl = document.getElementById('pause-controls-panel');
      this.pauseResumeBtn = document.getElementById('pause-resume-btn');
      this.pauseMenuBtn = document.getElementById('pause-menu-btn');

      // End screen elements
      this.endOverlayEl = document.getElementById('end-overlay');
      this.endTitleEl = document.getElementById('end-title');
      this.endMetaEl = document.getElementById('end-meta');
      this.finalScoreEl = document.getElementById('final-score');
      this.finalScoreMaxEl = document.getElementById('final-score-max');
      this.sessionStatsEl = document.getElementById('session-stats');
      this.turnBreakdownEl = document.getElementById('turn-breakdown');
      this.playAgainBtn = document.getElementById('play-again-btn');
      this.endMenuBtn = document.getElementById('end-menu-btn');

      this.renderer = new FieldRenderer(this.canvas);
      this.audio = new SoundEngine();
      this.cheerMinigame = global.QBCheer
        ? new global.QBCheer.CheerMinigame({
            audio: this.audio,
            onExit: () => this._showMenu(),
          })
        : null;
      this.fgMinigame = global.QBFG
        ? new global.QBFG.FgMinigame({
            audio: this.audio,
            onExit: () => this._showMenu(),
          })
        : null;
      this.qb = new Quarterback(DEFAULT_QB);

      this.selectedMode = 'full';
      this.selectedDifficulty = 'easy';
      this.selectedWeather = 'off';
      this.selectedRouteLines = 'always';
      this.selectedCoverageColors = 'on';
      this.selectedSuperDef = 'off';
      this.selectedRunMode = 'experimental';
      this.selectedTurns = GAME.DEFAULT_TURNS;
      this.selectedPracticePlay = 'random';
      this.selectedPracticeCoverage = 'auto';
      this.playQueue = [];
      this.lastPlayId = null;
      this._lastCountdownTick = null;

      const defaultCamX = FIELD.WIDTH / 2;
      const defaultCamY = (FIELD.VIEW_MIN_Y + FIELD.VIEW_MAX_Y) / 2;

      this.state = {
        phase: 'MENU', // MENU | PRE_SNAP | PLAYING | BALL_IN_FLIGHT | TURN_RESULT | GAME_OVER
        paused: false,
        mode: 'drill', // drill | practice
        difficulty: 'easy',
        weatherMode: 'off',
        routeLinesMode: 'always',
        coverageColorsMode: 'on',
        superDefender: 'off',
        runMode: 'experimental',
        jukeDismissLockoutUntil: 0,
        practicePlay: 'random',
        practiceCoverage: 'auto',
        turn: 1,
        totalTurns: GAME.DEFAULT_TURNS,
        audiblesRemaining: 0,
        drillClock: GAME.DRILL_DURATION,
        drillClockRunning: false,
        yardLine: GAME.DRILL_START_YARD,
        down: 1,
        yardsToGo: 10,
        downDistanceText: '1ST & 10',
        drillEndReason: null,
        touchdowns: 0,
        hurryUp: null,
        pendingDrillAdvance: null,
        full: null,
        score: 0,
        turnScores: [],
        playName: '',
        playFormation: null,
        pumpFakeUsed: false,
        pumpFakeRecovery: 0,
        pumpFakeFx: null, // { timer, duration, targetX, targetY }
        camera: {
          x: defaultCamX,
          y: defaultCamY,
          zoom: 1.0,
          targetX: defaultCamX,
          targetY: defaultCamY,
          targetZoom: 1.0,
        },
        wind: {
          mode: 'off',
          angle: 0,
          baseMph: 0,
          mph: 0,
          ax: 0,
          ay: 0,
        },
        windTime: 0,
        isBlitz: false,
        blitzType: null, // 'lb' | 'corner' | null
        coverageRevealed: false,
        postSnapElapsed: 0,
        readDelay: DEFENSE.READ_DELAY_NORMAL,
        sackTimer: GAME.SACK_DURATION,
        snapTimestamp: 0,
        resultTimestamp: 0,
        endScreenTimestamp: 0,
        ball: null,
        yac: null,
        rb: null,
        run: null,
        shortPassStreak: 0,
        runStreak: 0,
        downRunHistory: { 1: [], 2: [], 3: [], 4: [] },
        recentPlayTendencies: [],
        currentPlayDepth: 'medium',
        targetPoint: null,
        hoverPoint: null,
        throwCharge: null, // { startTime, x, y, loft }
        lastResult: null,
        fx: {
          shakeTimer: 0,
          shakeDuration: 0.25,
          shakeIntensity: 0,
          flashTimer: 0,
          flashDuration: 0.3,
          flashColor: 'rgba(239, 68, 68, 0.28)',
        },
        qb: this.qb,
        receivers: [],
        defenders: [],
        laserRobot: null,
        laserFx: null,
      };

      this._lastFrameTime = 0;
      this._populatePracticePlays();
      this._bindEvents();
      this._selectMode('full');
      this._selectDifficulty(this._loadPref('qbGame.difficulty', DIFFICULTIES, 'easy'), false);
      this._selectPracticeDifficulty(this._loadPref('qbGame.practiceDifficulty', DIFFICULTIES, 'easy'), false);
      this._selectWeather(this._loadPref('qbGame.weather', WEATHER.MODES, 'off'), false);
      this._selectRouteLines(this._loadPref('qbGame.routeLines', ROUTE_LINES, 'always'), false);
      this._selectCoverageColors(this._loadPref('qbGame.coverageColors', COVERAGE_COLORS, 'on'), false);
      this._selectSuperDef(this._loadPref('qbGame.superDef', SUPER_DEFENDERS.MODES, 'off'), false);
      this._selectPlayCallMode(this.callOwnPlays ? 'manual' : 'auto', false);
      if (this.menuVersionEl && GAME.VERSION) {
        this.menuVersionEl.textContent = `v${GAME.VERSION}`;
      }

      this._showMenu();
      this._handleDeepLink();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _handleDeepLink() {
      try {
        const params = new URLSearchParams(global.location.search || '');
        const matchCode = (params.get('match') || '').trim().toUpperCase();
        const leagueCode = (params.get('league') || '').trim().toUpperCase();
        if (!matchCode && !leagueCode) return;
        // Strip query params so reload doesn't re-open the invite screen
        if (global.history && typeof global.history.replaceState === 'function') {
          const cleanUrl = `${global.location.origin}${global.location.pathname}${global.location.hash || ''}`;
          global.history.replaceState(null, '', cleanUrl);
        }
        if (matchCode && global.QBOnlineMatch) {
          if (!global.qbOnlineMatch) {
            global.qbOnlineMatch = new global.QBOnlineMatch.OnlineMatchController();
          }
          global.qbOnlineMatch.openWithCode(matchCode);
        } else if (leagueCode) {
          const openLeague = () => {
            const seasonUi = global.QBSeasonUI || global.qbSeasonUI;
            if (seasonUi && typeof seasonUi.openOnlineWithCode === 'function') {
              seasonUi.openOnlineWithCode(leagueCode);
            }
          };
          if (global.QBSeasonUI || global.qbSeasonUI) {
            openLeague();
          } else {
            setTimeout(openLeague, 0);
          }
        }
      } catch (_e) {
        // Ignore URL parsing errors
      }
    }

    _populatePracticePlays() {
      this.practicePlaySelect.innerHTML = '';
      const randOpt = document.createElement('option');
      randOpt.value = 'random';
      randOpt.textContent = 'RANDOM PLAYS';
      this.practicePlaySelect.appendChild(randOpt);

      if (FORMATIONS && FORMATIONS.length > 0) {
        for (const form of FORMATIONS) {
          const plays = PLAYBOOK.filter((p) => p.formation === form.id);
          if (plays.length === 0) continue;
          const group = document.createElement('optgroup');
          group.label = `${form.label} (${plays.length})`;
          for (const play of plays) {
            const opt = document.createElement('option');
            opt.value = play.id;
            opt.textContent = play.name;
            group.appendChild(opt);
          }
          this.practicePlaySelect.appendChild(group);
        }
      } else {
        for (const play of PLAYBOOK) {
          const opt = document.createElement('option');
          opt.value = play.id;
          opt.textContent = play.name;
          this.practicePlaySelect.appendChild(opt);
        }
      }
    }

    _syncViewportHeight() {
      const vv = window.visualViewport;
      const h =
        vv && Number.isFinite(vv.height)
          ? Math.min(window.innerHeight, vv.height)
          : window.innerHeight;
      if (h > 0) {
        document.documentElement.style.setProperty('--app-height', `${Math.floor(h)}px`);
      }
      if (vv && Number.isFinite(vv.offsetTop) && vv.offsetTop > 0) {
        window.scrollTo(0, 0);
      }
      this.renderer.resize();
    }

    _bindEvents() {
      const ua = navigator.userAgent || '';
      const isIos =
        /iPad|iPhone|iPod/.test(ua) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const isStandalone =
        Boolean(window.navigator.standalone) ||
        Boolean(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
      if (isIos && !isStandalone) {
        document.documentElement.classList.add('ios-safari-browser');
      }

      this._syncViewportHeight();
      window.addEventListener('resize', () => this._syncViewportHeight());
      window.addEventListener('orientationchange', () => {
        setTimeout(() => this._syncViewportHeight(), 120);
      });
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', () => this._syncViewportHeight());
        window.visualViewport.addEventListener('scroll', () => this._syncViewportHeight());
      }

      document.addEventListener('visibilitychange', () => {
        if (
          !document.hidden &&
          this.state.phase === 'MENU' &&
          this.menuOverlayEl &&
          !this.menuOverlayEl.classList.contains('hidden')
        ) {
          this._refreshHomeHub();
        }
      });

      if (this.incompleteInfoWrapEl) {
        this.incompleteInfoWrapEl.addEventListener('pointerdown', (e) => e.stopPropagation());
      }
      if (this.incompleteInfoBtnEl) {
        this.incompleteInfoBtnEl.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!this.incompleteInfoPopoverEl) return;
          const willOpen = this.incompleteInfoPopoverEl.classList.contains('hidden');
          this.incompleteInfoPopoverEl.classList.toggle('hidden', !willOpen);
          this.incompleteInfoBtnEl.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        });
      }
      if (this.incompleteInfoCloseEl) {
        this.incompleteInfoCloseEl.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.incompleteInfoPopoverEl) {
            this.incompleteInfoPopoverEl.classList.add('hidden');
          }
          if (this.incompleteInfoBtnEl) {
            this.incompleteInfoBtnEl.setAttribute('aria-expanded', 'false');
          }
        });
      }

      this.canvas.addEventListener('contextmenu', (e) => {
        e.preventDefault();
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button === 2) {
          if (this.state.phase !== 'RPO_RUN') {
            this._handlePumpFake(e);
          }
          return;
        }
        if (e.button !== 0) return;
        this._handlePointerDown(e);
      });

      // Prevent accidental clicks/taps on the next window during post-juke wait timer
      const blockDuringJukeLockout = (e) => {
        const until = this.state.jukeDismissLockoutUntil || 0;
        if (!until || performance.now() >= until) return;
        if (this.state.phase === 'RPO_RUN' && this.state.run && this.state.run.stage === 'JUKE_TIMING') {
          return;
        }
        const target = e.target;
        if (
          target &&
          target.closest &&
          target.closest('#hud-menu-btn, #hud-sfx-btn, #hud-fullscreen-btn')
        ) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
      };
      window.addEventListener('pointerdown', blockDuringJukeLockout, true);
      window.addEventListener('click', blockDuringJukeLockout, true);

      // Allow tapping anywhere on screen to lock the run quality / juke meter during RPO_RUN
      window.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        if (
          this.state.paused ||
          this.state.phase !== 'RPO_RUN' ||
          !this.state.run ||
          (this.state.run.stage !== 'TIMING' && this.state.run.stage !== 'JUKE_TIMING')
        ) {
          return;
        }
        // Let utility HUD buttons (Menu/Pause, SFX, Fullscreen) still work normally
        const target = e.target;
        if (
          target &&
          target.closest &&
          target.closest('#hud-menu-btn, #hud-sfx-btn, #hud-fullscreen-btn, .overlay:not(.hidden)')
        ) {
          return;
        }
        if (performance.now() < (this.state.run.timingReadyAt || 0)) return;
        if (this.state.run.stage === 'JUKE_TIMING') {
          this._lockJukeTiming(false);
        } else {
          this._lockRunTiming(false);
        }
      });

      this.canvas.addEventListener('pointermove', (e) => {
        this._handlePointerMove(e);
      });

      window.addEventListener('pointerup', (e) => {
        if (e.button !== 0) return;
        this._handlePointerUp(e);
      });

      this.canvas.addEventListener('pointerleave', () => {
        this.state.hoverPoint = null;
      });

      window.addEventListener('keydown', (e) => this._handleKeyDown(e));

      if (this.openQuickplayBtn) {
        this.openQuickplayBtn.addEventListener('click', () => {
          if (this.selectedMode === 'practice') {
            this._selectMode('full');
          }
          this._setMenuView('quickplay');
        });
      }
      if (this.openArcadeBtn) {
        this.openArcadeBtn.addEventListener('click', () => {
          this._setMenuView('arcade');
        });
      }
      if (this.quickplayBackBtn) {
        this.quickplayBackBtn.addEventListener('click', () => {
          this._setMenuView('home');
        });
      }
      if (this.arcadeBackBtn) {
        this.arcadeBackBtn.addEventListener('click', () => {
          this._setMenuView('home');
        });
      }
      if (this.continueMoreBtn) {
        this.continueMoreBtn.addEventListener('click', () => {
          this._continueExpanded = !this._continueExpanded;
          this._renderContinueStrip();
        });
      }
      if (this.openSettingsBtn) {
        this.openSettingsBtn.addEventListener('click', () => this._openSettings());
      }
      if (this.pauseSettingsBtn) {
        this.pauseSettingsBtn.addEventListener('click', () => this._openSettings());
      }
      if (this.pauseControlsBtn && this.pauseControlsPanelEl) {
        this.pauseControlsBtn.addEventListener('click', () => {
          const hidden = this.pauseControlsPanelEl.classList.toggle('hidden');
          this.pauseControlsBtn.textContent = hidden ? '🎮 CONTROLS' : '🎮 HIDE CONTROLS';
        });
      }
      if (this.playOptionsSummaryEl) {
        this.playOptionsSummaryEl.addEventListener('click', () => this._openSettings());
      }
      if (this.closeSettingsBtn) {
        this.closeSettingsBtn.addEventListener('click', () => this._closeSettings());
      }
      if (this.settingsOverlayEl) {
        this.settingsOverlayEl.addEventListener('click', (e) => {
          if (e.target === this.settingsOverlayEl) this._closeSettings();
        });
      }
      this.practiceDiffButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          this._selectPracticeDifficulty(btn.dataset.practiceDiff, true);
        });
      });
      if (this.startPracticeBtn) {
        this.startPracticeBtn.addEventListener('click', () => {
          this.selectedMode = 'practice';
          this.selectedDifficulty = this.selectedPracticeDifficulty || 'easy';
          this._startSession();
        });
      }

      this.modeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          this._selectMode(btn.dataset.mode);
        });
      });

      this.diffButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          this._selectDifficulty(btn.dataset.difficulty);
        });
      });

      this.practicePlaySelect.addEventListener('change', () => {
        this.selectedPracticePlay = this.practicePlaySelect.value;
      });

      this.practiceCoverageSelect.addEventListener('change', () => {
        this.selectedPracticeCoverage = this.practiceCoverageSelect.value;
      });

      this.weatherButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          this._selectWeather(btn.dataset.weather);
        });
      });

      this.routeLinesButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          this._selectRouteLines(btn.dataset.routelines);
        });
      });

      this.coverageColorsButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          this._selectCoverageColors(btn.dataset.coveragecolors);
        });
      });

      this.superDefButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          this._selectSuperDef(btn.dataset.superdef);
        });
      });

      this.playCallModeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          this._selectPlayCallMode(btn.dataset.playcall, true);
        });
      });

      const syncAnnouncerOptionUI = () => {
        const isOff = Boolean(this.audio && this.audio.announcerMuted);
        const mode = isOff ? 'off' : 'on';
        this.announcerModeButtons.forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.announcer === mode);
        });
        if (this.announcerModeDescEl) {
          this.announcerModeDescEl.textContent = isOff
            ? 'PA announcer voice and down chimes are muted. Game SFX remain active.'
            : 'PA announcer calls downs, touchdowns, and kicks.';
        }
      };
      syncAnnouncerOptionUI();
      this.announcerModeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const turnOff = btn.dataset.announcer === 'off';
          if (this.audio && typeof this.audio.setAnnouncerMuted === 'function') {
            this.audio.setAnnouncerMuted(turnOff);
          }
          syncAnnouncerOptionUI();
        });
      });

      const syncCrowdOptionUI = () => {
        const isOff = Boolean(this.audio && this.audio.crowdMuted);
        const mode = isOff ? 'off' : 'on';
        this.crowdModeButtons.forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.crowd === mode);
        });
        if (this.crowdModeDescEl) {
          this.crowdModeDescEl.textContent = isOff
            ? 'Crowd cheers, boos, ambient tension, and stadium organ are muted.'
            : 'Dynamic stadium tension, cheers, boos, and organ fanfares.';
        }
      };
      syncCrowdOptionUI();
      this.crowdModeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const turnOff = btn.dataset.crowd === 'off';
          if (this.audio && typeof this.audio.setCrowdMuted === 'function') {
            this.audio.setCrowdMuted(turnOff);
          }
          if (!turnOff) {
            this._syncAmbientTension();
          }
          syncCrowdOptionUI();
        });
      });

      if (this.playCallBackBtn) {
        this.playCallBackBtn.addEventListener('click', () => {
          this._showPlayCallFormations();
        });
      }
      if (this.playCallPrevBtn) {
        this.playCallPrevBtn.addEventListener('click', () => {
          this._setPlayCallPage(this._playCallState.page - 1);
        });
      }
      if (this.playCallNextBtn) {
        this.playCallNextBtn.addEventListener('click', () => {
          this._setPlayCallPage(this._playCallState.page + 1);
        });
      }
      if (this.playCallTimeoutBtn) {
        this.playCallTimeoutBtn.addEventListener('click', () => {
          this._triggerPlayCallTimeout();
        });
      }
      if (this.playCallKneelBtn) {
        this.playCallKneelBtn.addEventListener('click', () => {
          this._triggerPlayCallKneel();
        });
      }
      this._bindPlayCallSwipe();

      this.hudAudibleBtn.addEventListener('click', () => {
        this._triggerAudible();
      });

      if (this.hudPumpBtn) {
        this.hudPumpBtn.addEventListener('click', () => {
          this._triggerPumpFake(this.qb.x, this.qb.y + 10);
        });
      }

      if (this.mobileAudibleBtn) {
        this.mobileAudibleBtn.addEventListener('click', () => {
          this._triggerAudible();
        });
      }

      if (this.mobilePumpBtn) {
        this.mobilePumpBtn.addEventListener('click', () => {
          this._triggerPumpFake(this.qb.x, this.qb.y + 10);
        });
      }

      if (this.hudFgBtn) {
        this.hudFgBtn.addEventListener('click', () => this._triggerFullKickFg());
      }
      if (this.mobileFgBtn) {
        this.mobileFgBtn.addEventListener('click', () => this._triggerFullKickFg());
      }
      if (this.hudSpikeBtn) {
        this.hudSpikeBtn.addEventListener('click', () => this._triggerFullSpike());
      }
      if (this.mobileSpikeBtn) {
        this.mobileSpikeBtn.addEventListener('click', () => this._triggerFullSpike());
      }
      if (this.hudKneelBtn) {
        this.hudKneelBtn.addEventListener('click', () => this._triggerFullKneel());
      }
      if (this.mobileKneelBtn) {
        this.mobileKneelBtn.addEventListener('click', () => this._triggerFullKneel());
      }
      const handleRunAction = (e) => {
        e.stopPropagation();
        if (this.state.phase === 'PLAYING') {
          if (this.state.rb && this.state.rb.rpoOpen) {
            this._triggerRpoHandoff();
          } else if (this._canQbScramble()) {
            this._triggerQbScramble();
          }
        } else if (this.state.phase === 'RPO_RUN' && this.state.run) {
          if (performance.now() < (this.state.run.timingReadyAt || 0)) return;
          if (this.state.run.stage === 'TIMING') {
            this._lockRunTiming(false);
          } else if (this.state.run.stage === 'JUKE_TIMING') {
            this._lockJukeTiming(false);
          } else if (this.state.run.stage === 'GAP_SELECT') {
            this._selectRunGap('mid', false);
          }
        }
      };
      if (this.hudRunBtn) {
        this.hudRunBtn.addEventListener('click', handleRunAction);
      }
      if (this.mobileRunBtn) {
        this.mobileRunBtn.addEventListener('click', handleRunAction);
      }
      if (this.callTimeoutBtn) {
        this.callTimeoutBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this._triggerFullTimeout();
        });
      }
      if (this.runClockBtn) {
        this.runClockBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this._triggerFullRunClock();
        });
      }
      if (this.resumeFullBtn) {
        this.resumeFullBtn.addEventListener('click', () => this._resumeSavedFullGame());
      }
      if (this.discardFullBtn) {
        this.discardFullBtn.addEventListener('click', () => {
          if (global.QBFullGame) global.QBFullGame.FullGameStorage.clear();
          this._syncResumeBox();
          this._selectMode('full');
          this._startSession();
        });
      }
      if (this.cpuDriveTimeoutBtn) {
        this.cpuDriveTimeoutBtn.addEventListener('click', () =>
          this._triggerPlayerTimeoutOnCpuDrive()
        );
      }
      if (this.cpuDriveSkipBtn) {
        this.cpuDriveSkipBtn.addEventListener('click', () => this._skipCpuDriveTicker());
      }
      if (this.cpuDriveContinueBtn) {
        this.cpuDriveContinueBtn.addEventListener('click', () => this._finishCpuDriveTicker());
      }

      this.startGameBtn.addEventListener('click', () => {
        if (this.selectedMode === 'practice') {
          this.selectedMode = 'full';
        }
        this.selectedTurns = GAME.DEFAULT_TURNS;
        this._startSession();
      });

      if (this.openOnlineBtn) {
        this.openOnlineBtn.addEventListener('click', () => {
          if (global.QBAnalytics) global.QBAnalytics.track('online_hub_open');
          this._openUnifiedOnlineHub();
        });
      }
      if (this.openCheerBtn && this.cheerMinigame) {
        this.openCheerBtn.addEventListener('click', () => {
          if (global.QBAnalytics) global.QBAnalytics.track('minigame_open', { minigame: 'cheer' });
          this.menuOverlayEl.classList.add('hidden');
          this.cheerMinigame.open();
        });
      }

      if (this.openFgBtn && this.fgMinigame) {
        this.openFgBtn.addEventListener('click', () => {
          if (global.QBAnalytics) global.QBAnalytics.track('minigame_open', { minigame: 'fg' });
          this.menuOverlayEl.classList.add('hidden');
          this.fgMinigame.open();
        });
      }

      if (this.openPuntBtn && this.fgMinigame) {
        this.openPuntBtn.addEventListener('click', () => {
          if (global.QBAnalytics) global.QBAnalytics.track('minigame_open', { minigame: 'punt' });
          this.menuOverlayEl.classList.add('hidden');
          this.fgMinigame.openPuntChallenge();
        });
      }

      this.playAgainBtn.addEventListener('click', () => {
        if (
          this.state.phase === 'GAME_OVER' &&
          performance.now() - this.state.endScreenTimestamp < GAME.END_SCREEN_LOCKOUT_MS
        ) {
          return;
        }
        this._startSession();
      });

      this.endMenuBtn.addEventListener('click', () => {
        if (
          this.state.phase === 'GAME_OVER' &&
          performance.now() - this.state.endScreenTimestamp < GAME.END_SCREEN_LOCKOUT_MS
        ) {
          return;
        }
        this._showMenu();
      });

      this.hudMenuBtn.addEventListener('click', () => {
        if (this.state.phase === 'MENU' || this.state.phase === 'GAME_OVER') {
          this._showMenu();
        } else {
          this._togglePause();
        }
      });

      if (this.pauseResumeBtn) {
        this.pauseResumeBtn.addEventListener('click', () => {
          this._resumeGame();
        });
      }

      if (this.pauseMenuBtn) {
        this.pauseMenuBtn.addEventListener('click', () => {
          this._showMenu();
        });
      }

      const sfxButtons = [
        this.hudSfxBtn,
        this.mobileMenuSfxBtn,
        this.mobilePauseSfxBtn,
        this.settingsSfxBtn,
      ].filter(Boolean);
      const syncSfxLabels = () => {
        const label = this.audio.muted ? 'SFX: OFF' : 'SFX: ON';
        sfxButtons.forEach((btn) => {
          btn.textContent = label;
        });
      };
      syncSfxLabels();
      const handleSfxToggle = () => {
        this.audio.toggleMute();
        syncSfxLabels();
      };
      sfxButtons.forEach((btn) => btn.addEventListener('click', handleSfxToggle));

      const fsButtons = [
        this.hudFullscreenBtn,
        this.mobileMenuFullscreenBtn,
        this.mobilePauseFullscreenBtn,
        this.settingsFullscreenBtn,
      ].filter(Boolean);
      if (fsButtons.length > 0) {
        const fsSupported = Boolean(
          document.documentElement.requestFullscreen ||
            document.documentElement.webkitRequestFullscreen
        );
        if (!fsSupported) {
          fsButtons.forEach((btn) => btn.classList.add('hidden'));
        } else {
          fsButtons.forEach((btn) => {
            btn.addEventListener('click', () => {
              this._toggleFullscreen();
            });
          });
          const syncFs = () => {
            const isFs = Boolean(
              document.fullscreenElement || document.webkitFullscreenElement
            );
            const label = isFs ? 'EXIT FULL' : 'FULLSCREEN';
            fsButtons.forEach((btn) => {
              btn.textContent = label;
            });
            this.renderer.resize();
            requestAnimationFrame(() => this.renderer.resize());
            setTimeout(() => this.renderer.resize(), 150);
          };
          document.addEventListener('fullscreenchange', syncFs);
          document.addEventListener('webkitfullscreenchange', syncFs);
        }
      }
    }

    _handleKeyDown(e) {
      // Never intercept typing inside text inputs, selects, or textareas (e.g. 'F' in invite codes/names)
      const target = e.target;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const { phase } = this.state;

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        this._toggleFullscreen();
        return;
      }

      if (
        this.settingsOverlayEl &&
        !this.settingsOverlayEl.classList.contains('hidden')
      ) {
        if (e.code === 'Escape') {
          e.preventDefault();
          this._closeSettings();
        }
        return;
      }

      if (
        this.playCallOverlayEl &&
        !this.playCallOverlayEl.classList.contains('hidden')
      ) {
        if (this._playCallState.view === 'plays') {
          if (e.code === 'Escape' || e.code === 'Backspace') {
            e.preventDefault();
            this._showPlayCallFormations();
          } else if (e.code === 'ArrowLeft') {
            e.preventDefault();
            this._setPlayCallPage(this._playCallState.page - 1);
          } else if (e.code === 'ArrowRight') {
            e.preventDefault();
            this._setPlayCallPage(this._playCallState.page + 1);
          }
        }
        return;
      }

      if (
        (this.cheerMinigame && this.cheerMinigame.isActive()) ||
        (this.fgMinigame && this.fgMinigame.isActive()) ||
        (this.decisionOverlayEl && !this.decisionOverlayEl.classList.contains('hidden')) ||
        (this.cpuDriveOverlayEl && !this.cpuDriveOverlayEl.classList.contains('hidden'))
      ) {
        return;
      }

      if (
        (e.code === 'Escape' || e.key === 'p' || e.key === 'P') &&
        phase !== 'MENU' &&
        phase !== 'GAME_OVER'
      ) {
        e.preventDefault();
        this._togglePause();
        return;
      }

      if (this.state.paused) return;

      if ((e.key === 'a' || e.key === 'A') && phase === 'PRE_SNAP') {
        e.preventDefault();
        this._triggerAudible();
        return;
      }

      if ((e.key === 'h' || e.key === 'H') && phase === 'PLAYING') {
        e.preventDefault();
        this._triggerRpoHandoff();
        return;
      }

      if ((e.key === 's' || e.key === 'S') && phase === 'PLAYING') {
        e.preventDefault();
        this._triggerQbScramble();
        return;
      }

      if ((e.key === 'q' || e.key === 'Q') && phase === 'PLAYING') {
        e.preventDefault();
        const pt = this.state.hoverPoint || { x: this.qb.x, y: this.qb.y + 10 };
        this._triggerPumpFake(pt.x, pt.y);
        return;
      }

      if (phase === 'RPO_RUN' && this.state.run) {
        if (this.state.run.stage === 'GAP_SELECT') {
          if (e.key === '1' || e.key === 'a' || e.key === 'A' || e.code === 'ArrowLeft') {
            e.preventDefault();
            this._selectRunGap('left', false);
            return;
          }
          if (e.key === '2' || e.key === 'w' || e.key === 'W' || e.code === 'ArrowUp') {
            e.preventDefault();
            this._selectRunGap('mid', false);
            return;
          }
          if (e.key === '3' || e.key === 'd' || e.key === 'D' || e.code === 'ArrowRight') {
            e.preventDefault();
            this._selectRunGap('right', false);
            return;
          }
        } else if (this.state.run.stage === 'TIMING') {
          if (e.code === 'Space' || e.code === 'Enter') {
            e.preventDefault();
            if (performance.now() < (this.state.run.timingReadyAt || 0)) return;
            this._lockRunTiming(false);
            return;
          }
        } else if (this.state.run.stage === 'JUKE_TIMING') {
          if (e.code === 'Space' || e.code === 'Enter') {
            e.preventDefault();
            if (performance.now() < (this.state.run.timingReadyAt || 0)) return;
            this._lockJukeTiming(false);
            return;
          }
        }
      }

      if (e.code === 'Space' || e.code === 'Enter') {
        if (performance.now() < (this.state.jukeDismissLockoutUntil || 0)) {
          e.preventDefault();
          return;
        }
        if (phase === 'PRE_SNAP') {
          e.preventDefault();
          this._triggerSnap();
        } else if (phase === 'TURN_RESULT') {
          e.preventDefault();
          this._advanceAfterResult();
        }
      }
    }

    _toggleFullscreen() {
      const isFs = Boolean(
        document.fullscreenElement || document.webkitFullscreenElement
      );
      if (!isFs) {
        const el = document.documentElement;
        if (el.requestFullscreen) {
          el.requestFullscreen().catch(() => {});
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
      } else if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    }

    _getWorldPointFromEvent(e) {
      const rect = this.canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      return this.renderer.canvasToWorld(cx, cy);
    }

    _selectMode(modeId) {
      if (!MODES[modeId]) return;
      this.selectedMode = modeId;

      this.modeButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.mode === modeId);
      });
      if (this.modeDescEl) {
        this.modeDescEl.textContent = MODES[modeId].description;
      }

      // Full Game has no "NO DEFENSE" option
      const hideNoDef = modeId === 'full';
      this.diffButtons.forEach((btn) => {
        if (btn.dataset.difficulty === 'no_defense') {
          btn.classList.toggle('hidden', hideNoDef);
        }
      });
      if (hideNoDef && this.selectedDifficulty === 'no_defense') {
        this._selectDifficulty('easy');
      }
      this._syncResumeBox();
    }

    _setMenuView(viewId) {
      if (!this.menuViews || !this.menuViews[viewId]) return;
      this._menuView = viewId;
      Object.entries(this.menuViews).forEach(([id, el]) => {
        if (el) el.classList.toggle('hidden', id !== viewId);
      });
      if (viewId === 'quickplay') {
        this._syncResumeBox();
        this._updatePlayOptionsSummary();
      } else if (viewId === 'home') {
        this._renderContinueStrip();
      }
    }

    _openSettings() {
      if (this.audio && typeof this.audio.stopAll === 'function') {
        this.audio.stopAll();
      }
      if (this.settingsOverlayEl) {
        this.settingsOverlayEl.classList.remove('hidden');
      }
    }

    _closeSettings() {
      if (this.settingsOverlayEl) {
        this.settingsOverlayEl.classList.add('hidden');
      }
    }

    _openUnifiedOnlineHub() {
      const items = this._onlineActiveItems || [];
      const hasUrgentLeague = items.some((i) => i.kind === 'online_league' && i.urgent);
      const hasUrgentMatch = items.some((i) => i.kind === 'online_match' && i.urgent);
      const hasAnyLeague = items.some((i) => i.kind === 'online_league');
      const hasAnyMatch = items.some((i) => i.kind === 'online_match');

      if ((hasUrgentLeague && !hasUrgentMatch) || (hasAnyLeague && !hasAnyMatch)) {
        const seasonUi = global.QBSeasonUI || global.qbSeasonUI;
        if (seasonUi && typeof seasonUi.openOnlineLeagues === 'function') {
          seasonUi.openOnlineLeagues();
          return;
        }
      }
      if (global.QBOnlineMatch) {
        if (!global.qbOnlineMatch) {
          global.qbOnlineMatch = new global.QBOnlineMatch.OnlineMatchController();
        }
        global.qbOnlineMatch.open(null);
      }
    }

    _syncResumeBox() {
      if (!this.resumeFullBoxEl || !global.QBFullGame) return;
      const saved = global.QBFullGame.FullGameStorage.load();
      const show = Boolean(saved) && this.selectedMode === 'full';
      this.resumeFullBoxEl.classList.toggle('hidden', !show);
      if (this.startGameBtn) {
        this.startGameBtn.classList.toggle('hidden', show);
      }
      if (show && this.resumeFullSummaryEl) {
        this.resumeFullSummaryEl.textContent =
          global.QBFullGame.FullGameStorage.formatSummary(saved);
      }
    }

    _loadPref(key, validMap, fallback) {
      try {
        const val = global.localStorage.getItem(key);
        return val && validMap && validMap[val] ? val : fallback;
      } catch (_e) {
        return fallback;
      }
    }

    _savePref(key, value) {
      try {
        global.localStorage.setItem(key, String(value));
      } catch (_e) {
        // Ignore storage errors
      }
    }

    _selectPracticeDifficulty(diffId, persist = true) {
      if (!DIFFICULTIES[diffId]) return;
      this.selectedPracticeDifficulty = diffId;
      if (persist) this._savePref('qbGame.practiceDifficulty', diffId);
      this.practiceDiffButtons.forEach((b) =>
        b.classList.toggle('active', b.dataset.practiceDiff === diffId)
      );
    }

    _selectDifficulty(diffId, persist = true) {
      if (!DIFFICULTIES[diffId]) return;
      if (this.selectedMode === 'full' && diffId === 'no_defense') {
        diffId = 'easy';
      }
      this.selectedDifficulty = diffId;
      if (persist) this._savePref('qbGame.difficulty', diffId);
      this.diffButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.difficulty === diffId);
      });
      this.diffDescEl.textContent = DIFFICULTIES[diffId].description;
    }

    _updatePlayOptionsSummary() {
      if (!this.playOptionsSummaryEl) return;
      const active = [];
      if (this.callOwnPlays) {
        active.push('CALL OWN PLAYS');
      }
      if (this.selectedRouteLines !== 'always' && ROUTE_LINES[this.selectedRouteLines]) {
        active.push(`LINES: ${ROUTE_LINES[this.selectedRouteLines].label}`);
      }
      if (this.selectedCoverageColors !== 'on') {
        active.push('COVERAGE COLORS: OFF');
      }
      if (active.length === 0) {
        this.playOptionsSummaryEl.classList.add('hidden');
        this.playOptionsSummaryEl.textContent = '';
      } else {
        this.playOptionsSummaryEl.textContent = `⚙️ SETTINGS: ${active.join('  •  ')}`;
        this.playOptionsSummaryEl.classList.remove('hidden');
      }
    }

    _selectWeather(weatherId, persist = true) {
      if (!WEATHER.MODES[weatherId]) return;
      this.selectedWeather = weatherId;
      if (persist) this._savePref('qbGame.weather', weatherId);
      this.weatherButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.weather === weatherId);
      });
      this.weatherDescEl.textContent = WEATHER.MODES[weatherId].description;
      this._updatePlayOptionsSummary();
    }

    _selectRouteLines(modeId, persist = true) {
      if (!ROUTE_LINES[modeId]) return;
      this.selectedRouteLines = modeId;
      if (persist) this._savePref('qbGame.routeLines', modeId);
      this.routeLinesButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.routelines === modeId);
      });
      this.routeLinesDescEl.textContent = ROUTE_LINES[modeId].description;
      this._updatePlayOptionsSummary();
    }

    _selectCoverageColors(modeId, persist = true) {
      if (!COVERAGE_COLORS[modeId]) return;
      this.selectedCoverageColors = modeId;
      if (persist) this._savePref('qbGame.coverageColors', modeId);
      this.coverageColorsButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.coveragecolors === modeId);
      });
      if (this.coverageColorsDescEl) {
        this.coverageColorsDescEl.textContent = COVERAGE_COLORS[modeId].description;
      }
      this._updatePlayOptionsSummary();
    }

    _selectSuperDef(modeId, persist = true) {
      if (!SUPER_DEFENDERS.MODES[modeId]) return;
      this.selectedSuperDef = modeId;
      if (persist) this._savePref('qbGame.superDef', modeId);
      this.superDefButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.superdef === modeId);
      });
      if (this.superDefDescEl) {
        this.superDefDescEl.textContent = SUPER_DEFENDERS.MODES[modeId].description;
      }
      this._updatePlayOptionsSummary();
    }

    _selectRunMode(modeId, persist = true) {
      if (!RUN_MODES[modeId]) return;
      this.selectedRunMode = modeId;
      if (persist) {
        try {
          global.localStorage.setItem('qbGame.runMode', modeId);
        } catch (_e) {
          // Ignore storage errors
        }
      }
      this.runModeButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.runmode === modeId);
      });
      if (this.runModeDescEl) {
        this.runModeDescEl.textContent = RUN_MODES[modeId].description;
      }
      this._updatePlayOptionsSummary();
    }

    _loadRunModePref() {
      try {
        const saved = global.localStorage.getItem('qbGame.runMode');
        return saved && RUN_MODES[saved] ? saved : 'standard';
      } catch (_e) {
        return 'standard';
      }
    }

    _loadCallOwnPlaysPref() {
      try {
        return global.localStorage.getItem('qbGame.callOwnPlays') === 'true';
      } catch (_e) {
        return false;
      }
    }

    _loadPlayPickCounts() {
      try {
        const raw = global.localStorage.getItem('qbGame.playPickCounts');
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch (_e) {
        return {};
      }
    }

    _recordPlayPick(playId) {
      if (!playId) return;
      this.playPickCounts[playId] = (this.playPickCounts[playId] || 0) + 1;
      try {
        global.localStorage.setItem(
          'qbGame.playPickCounts',
          JSON.stringify(this.playPickCounts)
        );
      } catch (_e) {
        // Ignore storage quota errors
      }
    }

    _selectPlayCallMode(modeId, persist = true) {
      const isManual = modeId === 'manual';
      this.callOwnPlays = isManual;
      this.playCallModeButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.playcall === (isManual ? 'manual' : 'auto'));
      });
      if (this.playCallModeDescEl) {
        this.playCallModeDescEl.textContent = isManual
          ? 'Choose your formation and play before each snap. Most-picked plays move to the top.'
          : 'Game automatically selects formations and plays for you.';
      }
      if (persist) {
        try {
          global.localStorage.setItem('qbGame.callOwnPlays', isManual ? 'true' : 'false');
        } catch (_e) {
          // Ignore storage errors
        }
      }
      this._updatePlayOptionsSummary();
    }

    _shouldOpenPlayCall() {
      return Boolean(
        this.callOwnPlays &&
          (this.state.mode === 'full' || this.state.mode === 'drill')
      );
    }

    _closePlayCallModal() {
      if (this.playCallOverlayEl) {
        this.playCallOverlayEl.classList.add('hidden');
      }
    }

    _openPlayCallModal() {
      if (!this.playCallOverlayEl) return;
      this._playCallState.view = 'formations';
      this._playCallState.formationId = null;
      this._playCallState.plays = [];
      this._playCallState.page = 0;
      this._playCallState.totalPages = 1;
      this._syncPlayCallHeaderAndFooter();
      this._showPlayCallFormations();
      this.playCallOverlayEl.classList.remove('hidden');
    }

    _syncPlayCallHeaderAndFooter() {
      if (!this.playCallOverlayEl) return;
      const isFull = this.state.mode === 'full' && Boolean(this.state.full);
      const dd = formatDownDistance(
        this.state.down,
        this.state.yardsToGo,
        this.state.yardLine
      );
      const spot = formatYardLine(this.state.yardLine);

      if (isFull) {
        const f = this.state.full;
        const qLbl = f.quarter <= 4 ? `Q${f.quarter}` : 'OT';
        const clkState = f.clockRunning ? 'CLOCK RUNNING' : 'CLOCK STOPPED';
        if (this.playCallKickerEl) {
          this.playCallKickerEl.textContent = `${qLbl} ${formatClock(f.clockSec)} (${clkState})  •  YOU ${f.playerScore} – ${f.cpuScore} CPU`;
        }
        if (this.playCallTitleEl) {
          this.playCallTitleEl.textContent = f.isTwoPtAttempt
            ? '2-PT CONVERSION AT OPP 2'
            : `${dd} AT ${spot}`;
        }
        if (this.playCallTimeoutBtn) {
          this.playCallTimeoutBtn.classList.remove('hidden');
          const canTo = f.playerTimeouts > 0 && f.clockRunning && !f.isTwoPtAttempt;
          this.playCallTimeoutBtn.disabled = !canTo;
          this.playCallTimeoutBtn.textContent = canTo
            ? `CALL TIMEOUT (${f.playerTimeouts})`
            : `TIMEOUT (${f.playerTimeouts})`;
        }
        if (this.playCallKneelBtn) {
          this.playCallKneelBtn.classList.remove('hidden');
          this.playCallKneelBtn.disabled = Boolean(f.isTwoPtAttempt);
          this.playCallKneelBtn.textContent = 'KNEEL (-1 YD)';
        }
      } else {
        if (this.playCallKickerEl) {
          this.playCallKickerEl.textContent = `2-MIN DRILL  •  ${formatClock(this.state.drillClock)}`;
        }
        if (this.playCallTitleEl) {
          this.playCallTitleEl.textContent = `${dd} AT ${spot}`;
        }
        if (this.playCallTimeoutBtn) {
          this.playCallTimeoutBtn.classList.remove('hidden');
          this.playCallTimeoutBtn.disabled = true;
          this.playCallTimeoutBtn.textContent = 'TIMEOUT (N/A)';
        }
        if (this.playCallKneelBtn) {
          this.playCallKneelBtn.classList.remove('hidden');
          this.playCallKneelBtn.disabled = true;
          this.playCallKneelBtn.textContent = 'KNEEL (N/A)';
        }
      }
    }

    _showPlayCallFormations() {
      this._playCallState.view = 'formations';
      if (this.playCallBackBtn) this.playCallBackBtn.classList.add('hidden');
      if (this.playCallPlaysViewEl) this.playCallPlaysViewEl.classList.add('hidden');
      if (this.playCallFormationsViewEl) this.playCallFormationsViewEl.classList.remove('hidden');
      if (!this.playCallFormationsGridEl) return;

      this.playCallFormationsGridEl.innerHTML = '';
      for (const form of FORMATIONS) {
        const formPlays = PLAYBOOK.filter((p) => p.formation === form.id);
        if (formPlays.length === 0) continue;
        const totalPicks = formPlays.reduce(
          (sum, p) => sum + (this.playPickCounts[p.id] || 0),
          0
        );
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'playcall-form-btn';
        btn.innerHTML =
          `<span class="playcall-form-name">${form.label}</span>` +
          `<span class="playcall-form-meta">${formPlays.length} PLAYS${totalPicks > 0 ? `  •  ★ ${totalPicks}` : ''}</span>`;
        btn.addEventListener('click', () => {
          this._openPlayCallFormation(form.id);
        });
        this.playCallFormationsGridEl.appendChild(btn);
      }
    }

    _openPlayCallFormation(formationId) {
      const form = FORMATIONS.find((f) => f.id === formationId);
      const indexed = PLAYBOOK.map((play, idx) => ({ play, idx })).filter(
        (item) => item.play.formation === formationId
      );
      // Sort most-picked plays to the top (original playbook order as tie-breaker)
      indexed.sort((a, b) => {
        const ca = this.playPickCounts[a.play.id] || 0;
        const cb = this.playPickCounts[b.play.id] || 0;
        if (cb !== ca) return cb - ca;
        return a.idx - b.idx;
      });
      const sortedPlays = indexed.map((item) => item.play);
      const perPage = 6;
      this._playCallState.view = 'plays';
      this._playCallState.formationId = formationId;
      this._playCallState.plays = sortedPlays;
      this._playCallState.totalPages = Math.max(1, Math.ceil(sortedPlays.length / perPage));
      this._playCallState.page = 0;

      if (this.playCallFormationNameEl) {
        this.playCallFormationNameEl.textContent = form ? form.label : formationId;
      }
      if (this.playCallBackBtn) this.playCallBackBtn.classList.remove('hidden');
      if (this.playCallFormationsViewEl) this.playCallFormationsViewEl.classList.add('hidden');
      if (this.playCallPlaysViewEl) this.playCallPlaysViewEl.classList.remove('hidden');

      this._setPlayCallPage(0);
    }

    _setPlayCallPage(pageIdx) {
      const total = this._playCallState.totalPages || 1;
      const clamped = Math.max(0, Math.min(total - 1, pageIdx));
      this._playCallState.page = clamped;

      const perPage = 6;
      const start = clamped * perPage;
      const slice = this._playCallState.plays.slice(start, start + perPage);

      if (this.playCallPageLabelEl) {
        this.playCallPageLabelEl.textContent =
          total > 1 ? `PAGE ${clamped + 1} / ${total} • SWIPE` : `PAGE 1 / 1`;
      }
      if (this.playCallPrevBtn) this.playCallPrevBtn.disabled = clamped <= 0;
      if (this.playCallNextBtn) this.playCallNextBtn.disabled = clamped >= total - 1;

      if (this.playCallDotsEl) {
        this.playCallDotsEl.innerHTML = '';
        for (let i = 0; i < total; i++) {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = `playcall-dot${i === clamped ? ' active' : ''}`;
          dot.setAttribute('aria-label', `Page ${i + 1}`);
          dot.addEventListener('click', () => this._setPlayCallPage(i));
          this.playCallDotsEl.appendChild(dot);
        }
      }

      if (!this.playCallPlaysGridEl) return;
      this.playCallPlaysGridEl.innerHTML = '';
      for (const play of slice) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'playcall-play-card';

        const cvs = document.createElement('canvas');
        cvs.className = 'playcall-play-canvas';
        cvs.width = 200;
        cvs.height = 100;
        this._drawMiniPlayDiagram(cvs, play);
        card.appendChild(cvs);

        const picks = this.playPickCounts[play.id] || 0;
        if (picks > 0) {
          const badge = document.createElement('span');
          badge.className = 'playcall-play-picks';
          badge.textContent = `★ ${picks}`;
          card.appendChild(badge);
        }

        const nameEl = document.createElement('span');
        nameEl.className = 'playcall-play-name';
        nameEl.textContent = play.name;
        card.appendChild(nameEl);

        card.addEventListener('click', (e) => {
          if (this._playCallSuppressClick) {
            e.preventDefault();
            return;
          }
          this._pickPlayFromPlayCall(play);
        });
        this.playCallPlaysGridEl.appendChild(card);
      }
    }

    _drawMiniPlayDiagram(canvas, playSpec) {
      const ctx = canvas.getContext('2d');
      if (!ctx || !playSpec) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Map world coordinates: x in [0..FIELD.WIDTH], y in [-6..34]
      let maxY = 24;
      for (const rec of playSpec.receivers || []) {
        for (const pt of rec.route || []) {
          if (pt.y > maxY) maxY = pt.y;
        }
      }
      const viewMinY = -6;
      const viewMaxY = Math.min(46, maxY + 4);
      const padX = 12;
      const padTop = 8;
      const padBot = 8;
      const toX = (wx) => padX + (clamp(wx, 0, FIELD.WIDTH) / FIELD.WIDTH) * (w - padX * 2);
      const toY = (wy) =>
        h - padBot - ((wy - viewMinY) / (viewMaxY - viewMinY)) * (h - padTop - padBot);

      // Line of scrimmage
      const losY = toY(0);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(6, losY);
      ctx.lineTo(w - 6, losY);
      ctx.stroke();
      ctx.setLineDash([]);

      // QB dot
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(toX(FIELD.WIDTH / 2), toY(-4.2), 3, 0, Math.PI * 2);
      ctx.fill();

      // Receiver routes
      for (const rec of playSpec.receivers || []) {
        const pts = rec.route || [];
        if (pts.length === 0) continue;
        const color = rec.role === 'TE' ? '#facc15' : '#38bdf8';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(toX(pts[0].x), toY(pts[0].y));
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(toX(pts[i].x), toY(pts[i].y));
        }
        ctx.stroke();

        // Starting receiver dot
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(toX(pts[0].x), toY(pts[0].y), 2.8, 0, Math.PI * 2);
        ctx.fill();

        // Arrowhead at end of route
        if (pts.length >= 2) {
          const pPrev = pts[pts.length - 2];
          const pEnd = pts[pts.length - 1];
          const ex = toX(pEnd.x);
          const ey = toY(pEnd.y);
          const ang = Math.atan2(ey - toY(pPrev.y), ex - toX(pPrev.x));
          const len = 5.5;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex - len * Math.cos(ang - 0.5), ey - len * Math.sin(ang - 0.5));
          ctx.lineTo(ex - len * Math.cos(ang + 0.5), ey - len * Math.sin(ang + 0.5));
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    _pickPlayFromPlayCall(playSpec) {
      if (!playSpec) return;
      this._recordPlayPick(playSpec.id);
      this._closePlayCallModal();
      const playData = this._buildTurnPlay(
        false,
        this.state.yardLine,
        this.qb.x,
        null,
        null,
        playSpec.id
      );
      this._applyTurnPlay(playData);
      this.audio.playAudible();
      if (this.state.mode === 'full' && this.state.full) {
        this._saveFullGame();
      }
    }

    _triggerPlayCallTimeout() {
      if (this.state.mode !== 'full' || !this.state.full) return;
      const f = this.state.full;
      if (f.clockSec <= 0) {
        this._closePlayCallModal();
        this._handleFullQuarterExpired();
        return;
      }
      if (f.playerTimeouts <= 0 || !f.clockRunning || f.isTwoPtAttempt) return;
      f.playerTimeouts -= 1;
      f.clockRunning = false;
      if (this.audio && typeof this.audio.playWhistle === 'function') {
        this.audio.playWhistle('double', 0);
      }
      if (this.audio && typeof this.audio.announceClip === 'function') {
        this.audio.announceClip('timeout', { delayMs: 340, emphatic: false });
      }
      this._updateHUD();
      this._syncPlayCallHeaderAndFooter();
      this._saveFullGame();
    }

    _triggerPlayCallKneel() {
      if (this.state.mode !== 'full' || !this.state.full || this.state.full.isTwoPtAttempt) {
        return;
      }
      this._closePlayCallModal();
      this._triggerFullKneel();
    }

    _bindPlayCallSwipe() {
      const area = this.playCallSwipeAreaEl;
      if (!area) return;
      let startX = 0;
      let startY = 0;
      let tracking = false;

      const onStart = (x, y) => {
        if (this._playCallState.view !== 'plays') return;
        startX = x;
        startY = y;
        tracking = true;
      };

      const onEnd = (x, y) => {
        if (!tracking) return;
        tracking = false;
        const dx = x - startX;
        const dy = y - startY;
        if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          this._playCallSuppressClick = true;
          setTimeout(() => {
            this._playCallSuppressClick = false;
          }, 120);
          if (dx < 0) {
            this._setPlayCallPage(this._playCallState.page + 1);
          } else {
            this._setPlayCallPage(this._playCallState.page - 1);
          }
        }
      };

      area.addEventListener(
        'touchstart',
        (e) => {
          if (e.touches && e.touches.length === 1) {
            onStart(e.touches[0].clientX, e.touches[0].clientY);
          }
        },
        { passive: true }
      );
      area.addEventListener(
        'touchend',
        (e) => {
          if (e.changedTouches && e.changedTouches.length === 1) {
            onEnd(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
          }
        },
        { passive: true }
      );
      area.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse') {
          onStart(e.clientX, e.clientY);
        }
      });
      area.addEventListener('pointerup', (e) => {
        if (e.pointerType === 'mouse') {
          onEnd(e.clientX, e.clientY);
        }
      });
    }

    _triggerFx({ shake = 0, flashColor = null } = {}) {
      if (shake > 0) {
        this.state.fx.shakeIntensity = shake;
        this.state.fx.shakeDuration = 0.24;
        this.state.fx.shakeTimer = 0.24;
      }
      if (flashColor) {
        this.state.fx.flashColor = flashColor;
        this.state.fx.flashDuration = 0.32;
        this.state.fx.flashTimer = 0.32;
      }
    }

    _resetCamera(immediate = false) {
      const cx = FIELD.WIDTH / 2;
      const cy = (FIELD.VIEW_MIN_Y + FIELD.VIEW_MAX_Y) / 2;
      const cam = this.state.camera;
      cam.targetX = cx;
      cam.targetY = cy;
      cam.targetZoom = 1.0;
      if (immediate) {
        cam.x = cx;
        cam.y = cy;
        cam.zoom = 1.0;
      }
    }

    _updateCamera(dt) {
      const cam = this.state.camera;
      const { phase, ball, targetPoint, lastResult } = this.state;

      if (phase === 'BALL_IN_FLIGHT' && ball) {
        // Track smoothly between the ball and its target landing area
        const progress = clamp(
          ball.elapsed / Math.max(0.2, ball.flightTimeToTarget),
          0,
          1
        );
        const focusX = targetPoint
          ? ball.x * (0.45 + 0.55 * progress) + targetPoint.x * (0.55 - 0.55 * progress)
          : ball.x;
        const focusY = targetPoint
          ? ball.y * (0.45 + 0.55 * progress) + targetPoint.y * (0.55 - 0.55 * progress)
          : ball.y;

        cam.targetZoom = 2.15;
        cam.targetX = focusX;
        cam.targetY = focusY;
      } else if (phase === 'YAC_RUN' && this.state.yac && this.state.yac.wr) {
        cam.targetZoom = 2.15;
        cam.targetX = this.state.yac.wr.x;
        cam.targetY = this.state.yac.wr.y;
      } else if (phase === 'RPO_RUN' && this.state.run && this.state.run.rb) {
        if (this.state.run.stage === 'RUN_OUT' || this.state.run.stage === 'JUKE_TIMING') {
          cam.targetZoom = 1.85;
          cam.targetX = this.state.run.rb.x;
          cam.targetY = this.state.run.rb.y + 3.0;
        } else {
          cam.targetZoom = 1.05;
          cam.targetX = FIELD.WIDTH / 2;
          cam.targetY = 12.0;
        }
      } else if (phase === 'TURN_RESULT' && (ball || (lastResult && lastResult.impactPoint))) {
        const imp = lastResult && lastResult.impactPoint
          ? lastResult.impactPoint
          : { x: ball.x, y: ball.y };
        cam.targetZoom = ball ? 2.35 : 1.95;
        cam.targetX = imp.x;
        cam.targetY = imp.y;
      } else {
        cam.targetZoom = 1.0;
        cam.targetX = FIELD.WIDTH / 2;
        cam.targetY = (FIELD.VIEW_MIN_Y + FIELD.VIEW_MAX_Y) / 2;
      }

      // Smooth exponential damping
      const zoomRate = phase === 'BALL_IN_FLIGHT' ? 3.8 : phase === 'TURN_RESULT' ? 4.8 : 6.5;
      const posRate = phase === 'BALL_IN_FLIGHT' ? 5.0 : phase === 'TURN_RESULT' ? 5.5 : 7.0;
      const zAlpha = 1 - Math.exp(-zoomRate * dt);
      const pAlpha = 1 - Math.exp(-posRate * dt);

      cam.zoom += (cam.targetZoom - cam.zoom) * zAlpha;
      cam.x += (cam.targetX - cam.x) * pAlpha;
      cam.y += (cam.targetY - cam.y) * pAlpha;

      // Clamp camera center so zoomed viewport stays cleanly inside the full world rectangle
      const sideMargin =
        this.renderer && Number.isFinite(this.renderer.sideMargin)
          ? this.renderer.sideMargin
          : FIELD.SIDE_MARGIN;
      const worldW = FIELD.WIDTH + sideMargin * 2;
      const worldH = FIELD.VIEW_MAX_Y - FIELD.VIEW_MIN_Y;
      const halfVisW = worldW / (2 * cam.zoom);
      const halfVisH = worldH / (2 * cam.zoom);

      const minCamX = -sideMargin + halfVisW;
      const maxCamX = FIELD.WIDTH + sideMargin - halfVisW;
      const minCamY = FIELD.VIEW_MIN_Y + halfVisH;
      let effectiveViewMaxY = FIELD.VIEW_MAX_Y;
      if (
        (this.state.mode === 'full' || this.state.mode === 'drill') &&
        this.state.run &&
        this.state.run.outcome &&
        this.state.run.outcome.isHugeBreakaway &&
        (phase === 'RPO_RUN' || phase === 'TURN_RESULT')
      ) {
        const goalLineY = GAME.DRILL_GOAL_LINE_YARD - (this.state.yardLine || GAME.DRILL_START_YARD);
        effectiveViewMaxY = Math.max(
          FIELD.VIEW_MAX_Y,
          goalLineY + GAME.DRILL_END_ZONE_DEPTH + 3.0
        );
      }
      const maxCamY = effectiveViewMaxY - halfVisH;

      cam.x = minCamX <= maxCamX ? clamp(cam.x, minCamX, maxCamX) : FIELD.WIDTH / 2;
      cam.y = minCamY <= maxCamY ? clamp(cam.y, minCamY, maxCamY) : (FIELD.VIEW_MIN_Y + effectiveViewMaxY) / 2;
    }

    _syncAudioStadiumContext() {
      if (!this.audio || typeof this.audio.setStadiumContext !== 'function') return;
      const sc = this.state.seasonContext;
      if (sc) {
        this.audio.setStadiumContext({
          isUserHome: sc.isUserHome !== false,
          isNeutralSite: Boolean(sc.isNeutralSite || sc.isSuperbOwl),
        });
      } else {
        this.audio.setStadiumContext({ isUserHome: true, isNeutralSite: false });
      }
    }

    _syncAmbientTension() {
      if (!this.audio || typeof this.audio.updateAmbientTension !== 'function') return;
      if (
        this.state.paused ||
        (this.state.mode !== 'full' && this.state.mode !== 'drill') ||
        this.state.phase === 'MENU' ||
        this.state.phase === 'GAME_OVER'
      ) {
        if (typeof this.audio.stopAmbientCrowd === 'function') {
          this.audio.stopAmbientCrowd();
        }
        return;
      }

      let tension = 0.16;
      if (this.state.down === 3) tension += 0.26;
      else if (this.state.down === 4) tension += 0.42;
      if (this.state.yardLine >= 80) tension += 0.24;

      if (this.state.mode === 'full' && this.state.full) {
        const f = this.state.full;
        const lateHalf = (f.quarter === 2 || f.quarter === 4 || f.quarter >= 5) && f.clockSec <= 120;
        if (lateHalf) tension += 0.3;
        if (f.quarter >= 5) tension += 0.2;
      } else if (this.state.mode === 'drill' && this.state.drillClock <= 45) {
        tension += 0.28;
      }

      // Hostile road crowds get noticeably louder on key downs
      const sc = this.state.seasonContext;
      if (sc && sc.isUserHome === false && !sc.isNeutralSite && !sc.isSuperbOwl) {
        tension += 0.18;
      }

      this.audio.updateAmbientTension(Math.min(1, tension));
    }

    _announceCurrentDown() {
      if (!this.audio || typeof this.audio.announceDown !== 'function') return;
      if (this.state.mode !== 'full' && this.state.mode !== 'drill') return;
      const isTwoPt = Boolean(this.state.full && this.state.full.isTwoPtAttempt);
      const isHomeEmphatic = this.audio.isUserHome && !this.audio.isNeutralSite;

      if (isHomeEmphatic && typeof this.audio.playStadiumOrgan === 'function') {
        if (!isTwoPt && this.state.down === 1 && this.state.yardLine >= 80) {
          this.audio.playStadiumOrgan('charge');
        } else if (!isTwoPt && (this.state.down === 3 || this.state.down === 4)) {
          this.audio.playStadiumOrgan('third_down');
        }
      }

      this.audio.announceDown(this.state.down, this.state.yardsToGo, this.state.yardLine, {
        isTwoPt,
      });
    }

    _hideInGameHUD() {
      if (this.hudMenuBtn) this.hudMenuBtn.classList.add('hidden');
      if (this.hudAudibleBtn) this.hudAudibleBtn.classList.add('hidden');
      if (this.hudFgBtn) this.hudFgBtn.classList.add('hidden');
      if (this.hudSpikeBtn) this.hudSpikeBtn.classList.add('hidden');
      if (this.hudKneelBtn) this.hudKneelBtn.classList.add('hidden');
      if (this.hudRunBtn) this.hudRunBtn.classList.add('hidden');
      if (this.hudPumpBtn) this.hudPumpBtn.classList.add('hidden');
      if (this.mobileActionsEl) this.mobileActionsEl.classList.add('hidden');
      if (this.hudClockEl) this.hudClockEl.classList.add('hidden');
      if (this.hudTurnEl) {
        this.hudTurnEl.classList.add('hidden');
        this.hudTurnEl.textContent = '';
      }
      if (this.hudScoreEl) {
        this.hudScoreEl.classList.add('hidden');
        this.hudScoreEl.textContent = '';
      }
      if (this.hudModeEl) this.hudModeEl.textContent = '';
    }

    _showInGameHUD() {
      if (this.hudMenuBtn) this.hudMenuBtn.classList.remove('hidden');
      if (this.hudAudibleBtn) this.hudAudibleBtn.classList.remove('hidden');
      if (this.mobileActionsEl) this.mobileActionsEl.classList.remove('hidden');
      if (this.hudTurnEl) this.hudTurnEl.classList.remove('hidden');
      if (this.hudScoreEl) this.hudScoreEl.classList.remove('hidden');
    }

    _showMenu() {
      if (this.audio && typeof this.audio.stopAll === 'function') {
        this.audio.stopAll();
      } else {
        if (this.audio && typeof this.audio.stopAnnouncer === 'function') {
          this.audio.stopAnnouncer();
        }
        if (this.audio && typeof this.audio.stopAmbientCrowd === 'function') {
          this.audio.stopAmbientCrowd();
        }
      }
      const abortedSeason = this.state.seasonContext;
      if (abortedSeason && this.state.mode === 'full' && this.state.full && this.state.phase !== 'GAME_OVER') {
        this._saveFullGame();
      }
      this.state.seasonContext = null;
      this.state.seasonTheme = null;
      this._syncAudioStadiumContext();
      this.state.phase = 'MENU';
      this.state.paused = false;
      this._resetCamera(true);
      this.qb.x = DEFAULT_QB.x;
      this.qb.y = DEFAULT_QB.y;
      this.state.ball = null;
      this.state.yac = null;
      this.state.targetPoint = null;
      this.state.throwCharge = null;
      this.state.lastResult = null;
      this.state.hurryUp = null;
      this.state.pendingDrillAdvance = null;
      this.state.receivers = [];
      this.state.defenders = [];
      this.state.laserRobot = null;
      this.state.laserFx = null;
      this.state.isBlitz = false;
      this.state.blitzType = null;
      this.state.isOnlineMatchSession = false;
      this._onlineHandoffInFlight = false;
      if (this._endLockoutTimer) {
        clearTimeout(this._endLockoutTimer);
        this._endLockoutTimer = null;
      }
      this.playAgainBtn.disabled = false;
      this.endMenuBtn.disabled = false;
      this.endOverlayEl.classList.add('hidden');
      if (this.pauseOverlayEl) this.pauseOverlayEl.classList.add('hidden');
      if (this.decisionOverlayEl) this.decisionOverlayEl.classList.add('hidden');
      if (this.playCallOverlayEl) this.playCallOverlayEl.classList.add('hidden');
      if (this.cpuDriveOverlayEl) this.cpuDriveOverlayEl.classList.add('hidden');
      if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
      this._hideIncompleteInfo();
      if (this.fgMinigame && this.fgMinigame.isActive()) {
        this.fgMinigame.close();
      }
      if (this._cpuDriveTimer) {
        clearTimeout(this._cpuDriveTimer);
        this._cpuDriveTimer = null;
      }
      if (this.settingsOverlayEl) this.settingsOverlayEl.classList.add('hidden');
      this.menuOverlayEl.classList.remove('hidden');
      this._setMenuView('home');
      this._hideInGameHUD();
      this._syncResumeBox();
      this._refreshHomeHub();
      this.renderer.resize();
      if (abortedSeason && typeof abortedSeason.onAbort === 'function') {
        abortedSeason.onAbort();
      }
    }

    _collectActiveGames() {
      const items = [];
      const leagueLib = global.QBSeasonLeague;
      const seasonEng = global.QBSeasonEngine;

      // 1. Saved Quick Play Full Game
      let savedFull = null;
      if (global.QBFullGame && global.QBFullGame.FullGameStorage) {
        savedFull = global.QBFullGame.FullGameStorage.load();
        if (savedFull) {
          let savedAt = 0;
          try {
            const raw = global.localStorage.getItem(FULL_GAME.SAVE_STORAGE_KEY);
            if (raw) savedAt = JSON.parse(raw).savedAt || 0;
          } catch (_e) {
            // ignore
          }
          const qLabel = savedFull.quarter <= 4 ? `Q${savedFull.quarter || 1}` : 'OT';
          const s = Math.max(0, Math.ceil(savedFull.clockSec ?? FULL_GAME.QUARTER_DURATION));
          const clk = `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`;
          items.push({
            kind: 'full_game',
            id: 'full_game',
            priority: 1, // mid-game save
            urgent: false,
            updatedAt: savedAt,
            iconText: '🏈',
            title: 'Quick Play — Full Game',
            subtitle: `${qLabel} ${clk} • YOU ${savedFull.playerScore || 0} – ${savedFull.cpuScore || 0} CPU`,
            cta: 'RESUME',
            badge: `SAVED • ${qLabel}`,
          });
        }
      }

      // 2. Solo Season Active Slots
      const seasonItems = [];
      if (seasonEng && seasonEng.SeasonStorage && leagueLib) {
        const slots = seasonEng.SeasonStorage.loadAll();
        for (const slotId of seasonEng.SLOT_IDS || []) {
          const slot = slots && slots[slotId];
          if (!slot) continue;
          if (slot.activeSeason) {
            const act = slot.activeSeason;
            const team = leagueLib.getTeam(act.userTeamId);
            const rows = seasonEng.computeStandings(act.schedule);
            const r = rows && rows[act.userTeamId];
            const rec = r ? (r.t > 0 ? `${r.w}-${r.l}-${r.t}` : `${r.w}-${r.l}`) : '0-0';
            const stage =
              act.phase === 'playoffs'
                ? 'Playoffs'
                : `Week ${act.currentWeek || 1}`;
            const hasMidGame = Boolean(act.inProgressGame);
            const item = {
              kind: 'solo_season',
              id: slotId,
              priority: hasMidGame ? 1 : 2,
              urgent: false,
              updatedAt: act.updatedAt || act.savedAt || 0,
              teamId: team ? team.id : 'chi',
              title: team ? team.fullName : 'Solo Season',
              subtitle: `${stage} • ${rec}${hasMidGame ? ' • Mid-Game Save' : ''}`,
              cta: hasMidGame ? 'RESUME' : 'OPEN',
              shortBadge: act.phase === 'playoffs' ? `PLAYOFFS • ${rec}` : `WK ${act.currentWeek || 1} • ${rec}`,
            };
            items.push(item);
            seasonItems.push(item);
          } else if (slot.offseason) {
            const off = slot.offseason;
            const team = leagueLib.getTeam(off.userTeamId);
            const item = {
              kind: 'solo_season',
              id: slotId,
              priority: 2,
              urgent: false,
              updatedAt: 0,
              teamId: team ? team.id : 'chi',
              title: team ? team.fullName : 'Solo Season',
              subtitle: `Offseason Ready • Season ${off.nextSeasonNumber} Draft`,
              cta: 'DRAFT',
              shortBadge: `OFFSEASON S${off.nextSeasonNumber}`,
            };
            items.push(item);
            seasonItems.push(item);
          }
        }
      }

      // 3. Online Active Items (1v1 Matches + Shared Leagues)
      const onlineItems = this._onlineActiveItems || [];
      for (const oi of onlineItems) {
        items.push({
          kind: oi.kind,
          id: oi.id,
          priority: oi.urgent ? 0 : 2,
          urgent: Boolean(oi.urgent),
          urgentLabel: oi.urgentLabel || null,
          updatedAt: oi.updatedAt || 0,
          teamId: oi.teamId || 'chi',
          title: oi.title,
          subtitle: oi.subtitle,
          cta: oi.urgent ? 'PLAY' : 'OPEN',
        });
      }

      // Priority sort: 0 (Urgent Online) -> 1 (Mid-Game Save) -> 2 (Active Campaign), then newest first
      items.sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });

      return { items, savedFull, seasonItems, onlineItems };
    }

    _launchContinueItem(item) {
      if (!item) return;
      if (item.kind === 'full_game') {
        this._resumeSavedFullGame();
      } else if (item.kind === 'solo_season') {
        const seasonUi = global.QBSeasonUI || global.qbSeasonUI;
        if (seasonUi && typeof seasonUi.openSlotDirect === 'function') {
          seasonUi.openSlotDirect(item.id);
        } else if (seasonUi) {
          seasonUi.open();
        }
      } else if (item.kind === 'online_league') {
        const seasonUi = global.QBSeasonUI || global.qbSeasonUI;
        if (seasonUi && typeof seasonUi.openOnlineLeagueById === 'function') {
          seasonUi.openOnlineLeagueById(item.id);
        } else if (seasonUi) {
          seasonUi.open();
        }
      } else if (item.kind === 'online_match') {
        if (global.QBOnlineMatch) {
          if (!global.qbOnlineMatch) {
            global.qbOnlineMatch = new global.QBOnlineMatch.OnlineMatchController();
          }
          if (typeof global.qbOnlineMatch.openMatchDirect === 'function') {
            global.qbOnlineMatch.openMatchDirect(item.id);
          } else {
            global.qbOnlineMatch.open(null);
          }
        }
      }
    }

    _renderContinueStrip() {
      const { items, savedFull, seasonItems, onlineItems } = this._collectActiveGames();
      const leagueLib = global.QBSeasonLeague;

      // Update Mode Card Corner Badges
      if (this.badgeQuickplayEl) {
        if (savedFull) {
          const qLabel = savedFull.quarter <= 4 ? `Q${savedFull.quarter || 1}` : 'OT';
          this.badgeQuickplayEl.textContent = `SAVED • ${qLabel}`;
          this.badgeQuickplayEl.classList.remove('hidden', 'urgent');
        } else {
          this.badgeQuickplayEl.classList.add('hidden');
        }
      }

      if (this.badgeSeasonEl) {
        if (seasonItems.length === 1) {
          this.badgeSeasonEl.textContent = seasonItems[0].shortBadge;
          this.badgeSeasonEl.classList.remove('hidden', 'urgent');
        } else if (seasonItems.length > 1) {
          this.badgeSeasonEl.textContent = `${seasonItems.length} ACTIVE`;
          this.badgeSeasonEl.classList.remove('hidden', 'urgent');
        } else {
          this.badgeSeasonEl.classList.add('hidden');
        }
      }

      if (this.badgeOnlineEl) {
        const urgentOnline = onlineItems.filter((i) => i.urgent);
        const urgentCount = urgentOnline.length;
        if (this.openOnlineBtn) {
          this.openOnlineBtn.classList.toggle('has-urgent', urgentCount > 0);
        }
        if (urgentCount === 1) {
          const lbl = urgentOnline[0].urgentLabel || 'YOUR TURN';
          this.badgeOnlineEl.textContent = `● ${lbl}`;
          this.badgeOnlineEl.classList.remove('hidden');
          this.badgeOnlineEl.classList.add('urgent');
        } else if (urgentCount > 1) {
          const allTurns = urgentOnline.every((i) => i.urgentKind === 'turn');
          const allGames = urgentOnline.every((i) => i.urgentKind === 'league_game');
          const multiLbl = allTurns
            ? `${urgentCount} YOUR TURN`
            : allGames
            ? `${urgentCount} GAMES READY`
            : `${urgentCount} READY`;
          this.badgeOnlineEl.textContent = `● ${multiLbl}`;
          this.badgeOnlineEl.classList.remove('hidden');
          this.badgeOnlineEl.classList.add('urgent');
        } else if (onlineItems.length > 0) {
          this.badgeOnlineEl.textContent = `${onlineItems.length} ACTIVE`;
          this.badgeOnlineEl.classList.remove('hidden', 'urgent');
        } else {
          this.badgeOnlineEl.classList.add('hidden');
        }
      }

      // Render Smart Continue Strip (1 primary + expandable overflow)
      if (!this.continueStripEl || !this.continuePrimaryEl || !this.continueOverflowEl) return;
      if (items.length === 0) {
        this.continueStripEl.classList.add('hidden');
        this._continueExpanded = false;
        return;
      }

      const primary = items[0];
      const rest = items.slice(1);
      if (rest.length === 0) this._continueExpanded = false;
      const totalUrgent = items.filter((i) => i.urgent).length;
      const hiddenUrgentCount = rest.filter((i) => i.urgent).length;

      this.continueStripEl.classList.toggle('is-urgent', Boolean(primary.urgent));
      if (this.continueKickerEl) {
        if (primary.urgent) {
          this.continueKickerEl.textContent =
            totalUrgent > 1
              ? `🟢 ${primary.urgentLabel || 'YOUR TURN'} • ${totalUrgent} ONLINE READY`
              : `🟢 ${primary.urgentLabel || 'YOUR TURN'}`;
        } else {
          this.continueKickerEl.textContent = 'CONTINUE PLAYING';
        }
      }

      if (this.continueMoreBtn) {
        if (rest.length > 0) {
          this.continueMoreBtn.textContent = this._continueExpanded
            ? `HIDE (${rest.length}) ▴`
            : hiddenUrgentCount > 0
            ? `+${rest.length} MORE (${hiddenUrgentCount} READY) ▾`
            : `+${rest.length} MORE ▾`;
          this.continueMoreBtn.classList.toggle('has-urgent', !this._continueExpanded && hiddenUrgentCount > 0);
          this.continueMoreBtn.setAttribute('aria-expanded', this._continueExpanded ? 'true' : 'false');
          this.continueMoreBtn.classList.remove('hidden');
        } else {
          this.continueMoreBtn.classList.remove('has-urgent');
          this.continueMoreBtn.classList.add('hidden');
        }
      }

      const renderLogo = (it, size) => {
        if (it.teamId && leagueLib) {
          return leagueLib.getTeamLogoSvg(it.teamId, size);
        }
        return `<span class="continue-emoji">${it.iconText || '🏈'}</span>`;
      };

      const escape = (str) =>
        String(str == null ? '' : str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');

      this.continuePrimaryEl.innerHTML = `
        <div class="continue-row-left">
          <div class="continue-logo">${renderLogo(primary, 38)}</div>
          <div class="continue-meta">
            <div class="continue-title">${escape(primary.title)}</div>
            <div class="continue-sub">${escape(primary.subtitle)}</div>
          </div>
        </div>
        <button type="button" class="primary-btn continue-cta" data-continue-idx="0">${escape(primary.cta || 'RESUME')}</button>
      `;

      if (rest.length > 0 && this._continueExpanded) {
        this.continueOverflowEl.innerHTML = rest
          .map(
            (it, idx) => `
            <div class="continue-overflow-row ${it.urgent ? 'is-urgent' : ''}">
              <div class="continue-row-left">
                <div class="continue-logo-sm">${renderLogo(it, 28)}</div>
                <div class="continue-meta">
                  <div class="continue-title-sm">${escape(it.title)}${
              it.urgent ? ` <span class="continue-pill-urgent">${escape(it.urgentLabel || 'YOUR TURN')}</span>` : ''
            }</div>
                  <div class="continue-sub-sm">${escape(it.subtitle)}</div>
                </div>
              </div>
              <button type="button" class="hud-btn continue-cta-sm" data-continue-idx="${idx + 1}">${escape(it.cta || 'OPEN')}</button>
            </div>
          `
          )
          .join('');
        this.continueOverflowEl.classList.remove('hidden');
      } else {
        this.continueOverflowEl.innerHTML = '';
        this.continueOverflowEl.classList.add('hidden');
      }

      this.continueStripEl.querySelectorAll('[data-continue-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.continueIdx);
          if (Number.isFinite(idx) && items[idx]) {
            this._launchContinueItem(items[idx]);
          }
        });
      });

      this.continueStripEl.classList.remove('hidden');
    }

    async _refreshHomeHub() {
      // Immediate synchronous render from local saves + cached online items (zero layout shift)
      this._renderContinueStrip();

      // Silent background refresh from Supabase
      if (!global.QBSupabase || typeof global.QBSupabase.getOnlineActiveItems !== 'function') {
        return;
      }
      try {
        const fresh = await global.QBSupabase.getOnlineActiveItems();
        if (Array.isArray(fresh)) {
          this._onlineActiveItems = fresh;
          this._renderContinueStrip();
        }
      } catch (_e) {
        // Ignore offline/network errors silently on main menu
      }
    }

    _initSessionWind() {
      const modeCfg = WEATHER.MODES[this.state.weatherMode];
      if (!modeCfg || this.state.weatherMode === 'off') {
        this.state.wind = { mode: 'off', angle: 0, baseMph: 0, mph: 0, ax: 0, ay: 0 };
        return;
      }
      // Pick one consistent wind direction for the entire playthrough
      const angle = Math.random() * Math.PI * 2;
      const baseMph =
        modeCfg.baseMinMph +
        Math.random() * (modeCfg.baseMaxMph - modeCfg.baseMinMph);
      this.state.wind = {
        mode: this.state.weatherMode,
        angle,
        baseMph,
        mph: Math.round(baseMph),
        ax: 0,
        ay: 0,
      };
    }

    _rollTurnWind() {
      const w = this.state.wind;
      if (w.mode === 'off') {
        w.mph = 0;
        w.ax = 0;
        w.ay = 0;
        return;
      }
      const modeCfg = WEATHER.MODES[w.mode];
      let nextMph;
      if (w.mode === 'torrential') {
        // Can swing dramatically by up to 20 mph play-to-play while keeping direction consistent
        const delta = (Math.random() * 2 - 1) * modeCfg.varianceMph;
        nextMph = clamp(Math.round(w.mph + delta), modeCfg.minMph, modeCfg.maxMph);
      } else {
        // Slight play-to-play variation around base session wind
        const delta = (Math.random() * 2 - 1) * modeCfg.varianceMph;
        nextMph = clamp(Math.round(w.baseMph + delta), modeCfg.minMph, modeCfg.maxMph);
      }
      w.mph = nextMph;
      const accel = w.mph * WEATHER.ACCEL_PER_MPH;
      w.ax = Math.cos(w.angle) * accel;
      w.ay = Math.sin(w.angle) * accel;
    }

    _togglePause() {
      if (this.state.paused) {
        this._resumeGame();
      } else {
        this._pauseGame();
      }
    }

    _pauseGame() {
      if (this.state.phase === 'MENU' || this.state.phase === 'GAME_OVER') return;
      this.state.paused = true;
      if (this.audio && typeof this.audio.stopAll === 'function') {
        this.audio.stopAll();
      } else {
        if (this.audio && typeof this.audio.stopAnnouncer === 'function') {
          this.audio.stopAnnouncer();
        }
        if (this.audio && typeof this.audio.stopAmbientCrowd === 'function') {
          this.audio.stopAmbientCrowd();
        }
      }
      this.state.throwCharge = null;
      this._renderPauseStats();
      if (this.pauseOverlayEl) {
        this.pauseOverlayEl.classList.remove('hidden');
      }
    }

    _resumeGame() {
      this.state.paused = false;
      this._syncAmbientTension();
      if (this.pauseControlsPanelEl) {
        this.pauseControlsPanelEl.classList.add('hidden');
      }
      if (this.pauseControlsBtn) {
        this.pauseControlsBtn.textContent = '🎮 CONTROLS';
      }
      if (this.pauseOverlayEl) {
        this.pauseOverlayEl.classList.add('hidden');
      }
    }

    _renderPauseStats() {
      const diffLabel = DIFFICULTIES[this.state.difficulty].label;
      let meta = '';
      if (this.state.mode === 'classic') {
        meta = `CLASSIC  •  ${diffLabel}  •  TURN ${this.state.turn} OF ${this.state.totalTurns}`;
      } else if (this.state.mode === 'full' && this.state.full) {
        const f = this.state.full;
        const qLbl = f.quarter <= 4 ? `Q${f.quarter}` : 'OT';
        meta = `FULL GAME  •  ${diffLabel}  •  ${qLbl} ${formatClock(f.clockSec)}  •  YOU ${f.playerScore} – ${f.cpuScore} CPU`;
      } else if (this.state.mode === 'drill') {
        meta = `2-MIN DRILL  •  ${diffLabel}  •  ${formatClock(this.state.drillClock)} LEFT  •  ${this.state.touchdowns} TD`;
      } else {
        meta = `PRACTICE  •  ${diffLabel}  •  REP #${this.state.turn}`;
      }
      if (this.pauseMetaEl) {
        this.pauseMetaEl.textContent = meta;
      }

      if (!this.pauseStatsEl) return;
      const passAttempts = this.state.turnScores.filter((t) => isPassAttemptType(t.type));
      const completions = passAttempts.filter((t) => t.type === 'COMPLETE');
      const runs = this.state.turnScores.filter((t) => t.type === 'RUN' || t.type === 'FUMBLE');
      const rushYds = Math.round(runs.reduce((sum, t) => sum + (t.yards || 0), 0));
      const rushAvg = runs.length > 0 ? (rushYds / runs.length).toFixed(1) : '0.0';
      const compPct =
        passAttempts.length > 0
          ? Math.round((completions.length / passAttempts.length) * 100)
          : 0;
      const avgYds =
        completions.length > 0
          ? (
              completions.reduce((sum, t) => sum + (t.yards || 0), 0) /
              completions.length
            ).toFixed(1)
          : '0.0';

      this.pauseStatsEl.innerHTML = '';
      const cells = [
        { label: 'SCORE', value: formatNumber(this.state.score) },
        { label: 'COMP', value: `${completions.length}/${passAttempts.length}` },
        { label: 'CMP%', value: `${compPct}%` },
        { label: 'PASS AVG', value: avgYds },
        { label: 'RUSH', value: `${runs.length} ATT • ${rushYds} YDS` },
        { label: 'RUSH AVG', value: rushAvg },
      ];
      for (const c of cells) {
        const cell = document.createElement('div');
        cell.className = 'stat-cell';
        cell.innerHTML = `
          <span class="stat-label">${c.label}</span>
          <span class="stat-value">${c.value}</span>
        `;
        this.pauseStatsEl.appendChild(cell);
      }
    }

    _startSession() {
      if (this._endLockoutTimer) {
        clearTimeout(this._endLockoutTimer);
        this._endLockoutTimer = null;
      }
      this.playAgainBtn.disabled = false;
      this.endMenuBtn.disabled = false;
      this.menuOverlayEl.classList.add('hidden');
      this.endOverlayEl.classList.add('hidden');
      if (this.pauseOverlayEl) this.pauseOverlayEl.classList.add('hidden');
      this.state.paused = false;
      this._showInGameHUD();
      this.renderer.resize();

      this.state.mode = this.selectedMode;
      this.state.difficulty =
        this.selectedMode === 'full' && this.selectedDifficulty === 'no_defense'
          ? 'easy'
          : this.selectedDifficulty;
      this.state.weatherMode = this.selectedWeather;
      this.state.routeLinesMode = this.selectedRouteLines;
      this.state.coverageColorsMode = this.selectedCoverageColors;
      this.state.superDefender = this.selectedSuperDef;
      this.state.runMode = this.selectedRunMode;
      this.state.practicePlay = this.selectedPracticePlay;
      this.state.practiceCoverage = this.selectedPracticeCoverage;
      this.state.totalTurns = this.selectedTurns;
      this.state.audiblesRemaining =
        this.state.mode === 'practice'
          ? 99
          : this.state.mode === 'full'
            ? FULL_GAME.AUDIBLES_PER_PLAY
            : this.state.mode === 'drill'
              ? 3
              : Math.max(1, Math.ceil(this.selectedTurns / 3));
      this.state.drillClock = GAME.DRILL_DURATION;
      this.state.drillClockRunning = false;
      this.state.yardLine =
        this.state.mode === 'full' ? FULL_GAME.KICKOFF_YARD_LINE : GAME.DRILL_START_YARD;
      this.state.down = 1;
      this.state.yardsToGo = 10;
      this.state.downDistanceText = formatDownDistance(1, 10, this.state.yardLine);
      this.state.drillEndReason = null;
      this.state.touchdowns = 0;
      this.state.hurryUp = null;
      this.state.pendingDrillAdvance = null;
      this.state.full = null;
      if (!this._startingSeasonGame) {
        this.state.seasonContext = null;
        this.state.seasonTheme = null;
      }
      if (global.QBAnalytics) {
        const isSeason = Boolean(this._startingSeasonGame && this.state.seasonContext);
        global.QBAnalytics.track('mode_start', {
          mode: isSeason ? 'season' : this.state.mode,
          difficulty: this.state.difficulty,
          weather: this.state.weatherMode,
          is_season: isSeason,
        });
      }
      this._syncAudioStadiumContext();
      this.qb.x = DEFAULT_QB.x;
      this.qb.y = DEFAULT_QB.y;
      this.state.turn = 1;
      this.state.score = 0;
      this.state.turnScores = [];
      this.state.shortPassStreak = 0;
      this.state.runStreak = 0;
      this.state.downRunHistory = { 1: [], 2: [], 3: [], 4: [] };
      this.state.recentPlayTendencies = [];
      this.state.rb = null;
      this.state.run = null;
      this.playQueue = [];
      this.lastPlayId = null;

      this.hudClockEl.classList.toggle(
        'hidden',
        this.state.mode !== 'drill' && this.state.mode !== 'full'
      );

      this._initSessionWind();

      if (this.state.mode === 'full') {
        if (!this.state.seasonContext && global.QBFullGame) {
          global.QBFullGame.FullGameStorage.clear();
        }
        this.state.phase = 'PRE_SNAP';
        this._initFullGameState();
        this._updateHUD();
        this._startFullCoinToss(false);
        return;
      }

      this._setupTurn(false);
      this._updateHUD();
      if (this._shouldOpenPlayCall()) {
        this._openPlayCallModal();
      }
    }

    _getPlayDepthCategory(playSpec) {
      if (!playSpec || !playSpec.receivers || playSpec.receivers.length === 0) {
        return 'medium';
      }
      if (playSpec.goalLine) return 'short';
      let maxY = 0;
      let sumY = 0;
      let deepCount = 0;
      for (const rec of playSpec.receivers) {
        const rMax = (rec.route || []).reduce((m, pt) => Math.max(m, pt.y), 0);
        if (rMax > maxY) maxY = rMax;
        if (rMax >= 35) deepCount += 1;
        sumY += rMax;
      }
      const avgY = sumY / playSpec.receivers.length;
      if (maxY <= 18) return 'short';
      if (maxY >= 38 && (deepCount >= 2 || avgY >= 31)) return 'long';
      return 'medium';
    }

    _triggerAudible() {
      if (this.state.paused || this.state.phase !== 'PRE_SNAP' || this.state.audiblesRemaining <= 0) {
        return;
      }
      const lockForm =
        this.state.mode === 'full' ||
        (this.state.mode === 'drill' && this.state.drillClockRunning)
          ? this.state.playFormation
          : null;
      const formObj = lockForm ? FORMATIONS.find((f) => f.id === lockForm) : null;
      const formDesc = formObj
        ? `Keeping ${formObj.label} personnel. Pick route depth:`
        : 'Pick your audible route depth:';

      this._showDecisionModal({
        kicker: `AUDIBLE (${this.state.audiblesRemaining} LEFT)`,
        title: 'CHOOSE PLAY LENGTH',
        desc: formDesc,
        lockoutMs: 90,
        buttons: [
          {
            label: 'SHORT PASS (5–14 YDS)',
            primary: true,
            onClick: () => this._executeAudible('short', lockForm),
          },
          {
            label: 'MEDIUM PASS (12–25 YDS)',
            primary: false,
            onClick: () => this._executeAudible('medium', lockForm),
          },
          {
            label: 'LONG PASS (DEEP SHOTS)',
            primary: false,
            onClick: () => this._executeAudible('long', lockForm),
          },
          {
            label: 'CANCEL',
            primary: false,
            onClick: () => this._hideDecisionModal(),
          },
        ],
      });
    }

    _executeAudible(depthCategory, lockForm) {
      this._hideDecisionModal();
      if (this.state.paused || this.state.phase !== 'PRE_SNAP' || this.state.audiblesRemaining <= 0) {
        return;
      }
      this.state.audiblesRemaining -= 1;
      this.audio.playAudible(true);
      this._setupTurn(true, lockForm, depthCategory);
    }

    _nextPlaySpec(
      forceRandom = false,
      requiredFormation = null,
      depthCategory = null,
      forcedPlayId = null
    ) {
      if (forcedPlayId) {
        const forced = PLAYBOOK.find((p) => p.id === forcedPlayId);
        if (forced) {
          this.lastPlayId = forced.id;
          return forced;
        }
      }
      if (
        !forceRandom &&
        !requiredFormation &&
        !depthCategory &&
        this.state.mode === 'practice' &&
        this.state.practicePlay !== 'random'
      ) {
        const found = PLAYBOOK.find((p) => p.id === this.state.practicePlay);
        if (found) return found;
      }

      // Depth-filtered audible selection (respecting requiredFormation when it has plays of that depth)
      if (depthCategory) {
        let basePool = requiredFormation
          ? PLAYBOOK.filter((p) => p.formation === requiredFormation)
          : PLAYBOOK.filter((p) => !p.goalLine || depthCategory === 'short');
        if (basePool.length === 0) basePool = PLAYBOOK;

        let depthPool = basePool.filter(
          (p) => this._getPlayDepthCategory(p) === depthCategory && p.id !== this.lastPlayId
        );
        if (depthPool.length === 0) {
          depthPool = basePool.filter((p) => this._getPlayDepthCategory(p) === depthCategory);
        }
        // If locked formation has no plays in that depth bucket (e.g. GOAL_LINE audibling to medium/long),
        // widen to the full playbook's matching depth bucket rather than returning a short play!
        if (depthPool.length === 0) {
          const widePool = PLAYBOOK.filter(
            (p) =>
              (!p.goalLine || depthCategory === 'short') &&
              this._getPlayDepthCategory(p) === depthCategory
          );
          const freshWide = widePool.filter((p) => p.id !== this.lastPlayId);
          depthPool = freshWide.length > 0 ? freshWide : widePool;
        }
        if (depthPool.length === 0) {
          depthPool = basePool;
        }
        const play = depthPool[Math.floor(Math.random() * depthPool.length)];
        this.lastPlayId = play.id;
        return play;
      }

      const isTwoPt = Boolean(
        this.state.mode === 'full' && this.state.full && this.state.full.isTwoPtAttempt
      );

      // 2-Minute Drill (standalone mode or Full Game under 2:00 when not protecting a Q4 lead):
      // Only call medium and long plays with 4 receivers.
      if (!isTwoPt && this._isTwoMinPassDrillActive()) {
        const fourRecMedLong = PLAYBOOK.filter(
          (p) =>
            !p.goalLine &&
            (p.receivers || []).length >= 4 &&
            this._getPlayDepthCategory(p) !== 'short'
        );
        if (fourRecMedLong.length > 0) {
          let pool = requiredFormation
            ? fourRecMedLong.filter((p) => p.formation === requiredFormation)
            : fourRecMedLong;
          if (pool.length === 0) pool = fourRecMedLong;
          const fresh = pool.filter((p) => p.id !== this.lastPlayId);
          const pickFrom = fresh.length > 0 ? fresh : pool;
          const play = pickFrom[Math.floor(Math.random() * pickFrom.length)];
          this.lastPlayId = play.id;
          return play;
        }
      }

      // Winning in Q4 under 2:00 ("4-minute offense"): favor heavy run-friendly personnel
      if (!isTwoPt && !requiredFormation && this._isFourMinuteRunMode()) {
        const heavyPool = PLAYBOOK.filter(
          (p) => p.formation === '2WR_2TE' || p.goalLine
        );
        if (heavyPool.length > 0 && Math.random() < 0.8) {
          const fresh = heavyPool.filter((p) => p.id !== this.lastPlayId);
          const pickFrom = fresh.length > 0 ? fresh : heavyPool;
          const play = pickFrom[Math.floor(Math.random() * pickFrom.length)];
          this.lastPlayId = play.id;
          return play;
        }
      }

      if (requiredFormation) {
        const matching = PLAYBOOK.filter(
          (p) => p.formation === requiredFormation && p.id !== this.lastPlayId
        );
        const pool =
          matching.length > 0
            ? matching
            : PLAYBOOK.filter((p) => p.formation === requiredFormation);
        if (pool.length > 0) {
          const play = pool[Math.floor(Math.random() * pool.length)];
          this.lastPlayId = play.id;
          return play;
        }
      }

      // Dedicated Goal-Line / Short-Yardage play selection inside the 5 or on 2-pt conversions
      const isDrive = this.state.mode === 'drill' || this.state.mode === 'full';
      if (!requiredFormation && isDrive) {
        const goalLinePool = PLAYBOOK.filter((p) => p.goalLine);
        if (
          goalLinePool.length > 0 &&
          (isTwoPt || this.state.yardLine >= FULL_GAME.SHORT_YARDAGE_YARD_LINE)
        ) {
          const fresh = goalLinePool.filter((p) => p.id !== this.lastPlayId);
          const pickFrom = fresh.length > 0 ? fresh : goalLinePool;
          const play = pickFrom[Math.floor(Math.random() * pickFrom.length)];
          this.lastPlayId = play.id;
          return play;
        }
        if (
          goalLinePool.length > 0 &&
          this.state.yardsToGo <= FULL_GAME.SHORT_YARDAGE_TO_GO &&
          Math.random() < 0.65
        ) {
          const fresh = goalLinePool.filter((p) => p.id !== this.lastPlayId);
          const pickFrom = fresh.length > 0 ? fresh : goalLinePool;
          const play = pickFrom[Math.floor(Math.random() * pickFrom.length)];
          this.lastPlayId = play.id;
          return play;
        }
      }

      if (this.playQueue.length === 0) {
        // Keep regular plays in the standard shuffle queue (goal-line plays appear near goal line / short yardage)
        const stdPlays = PLAYBOOK.filter((p) => !p.goalLine);
        let shuffled = shuffleArray(stdPlays.length > 0 ? stdPlays : PLAYBOOK);
        if (shuffled.length > 1 && shuffled[0].id === this.lastPlayId) {
          const first = shuffled.shift();
          shuffled.push(first);
        }
        this.playQueue = shuffled;
      }
      const play = this.playQueue.shift();
      this.lastPlayId = play.id;
      return play;
    }

    _computeFrontAnticipation(playSpec, sMod) {
      const diffId = this.state.difficulty;
      if (diffId === 'no_defense') {
        return { anticipationChance: 0, cutReactBaseSec: 0.35 };
      }
      let chance = diffId === 'hard' ? 0.20 : diffId === 'medium' ? 0.13 : 0.08;
      const cutReactBaseSec = diffId === 'hard' ? 0.22 : diffId === 'medium' ? 0.28 : 0.35;

      const hist = this.state.recentPlayTendencies || [];
      const curDepth = this._getPlayDepthCategory(playSpec);
      const curForm = playSpec ? playSpec.formation : null;
      const curId = playSpec ? playSpec.id : null;

      // Repeating the exact same play lets defenders jump the break
      const recent6 = hist.slice(-6);
      const samePlayCount = curId ? recent6.filter((h) => h.playId === curId).length : 0;
      if (samePlayCount > 0) {
        chance += Math.min(0.30, samePlayCount * 0.15);
      }

      // Predictable route depth tendencies (e.g., repeatedly calling short or deep routes)
      const recent5 = hist.slice(-5);
      const sameDepthCount = recent5.filter((h) => h.depth === curDepth).length;
      if (sameDepthCount >= 3) {
        chance += Math.min(0.20, (sameDepthCount - 2) * 0.075);
      }
      if (curDepth === 'short' && (this.state.shortPassStreak || 0) >= 2) {
        chance += 0.09;
      }

      // Predictable formation usage
      const sameFormCount = curForm ? recent5.filter((h) => h.formation === curForm).length : 0;
      if (sameFormCount >= 4) {
        chance += 0.06;
      }

      // Season CB quality gently nudges route anticipation
      if (sMod && typeof sMod.cbTightnessMult === 'number') {
        chance += clamp((1 - sMod.cbTightnessMult) * 0.32, -0.07, 0.09);
      }

      return {
        anticipationChance: clamp(chance, 0.04, 0.58),
        cutReactBaseSec,
      };
    }

    _rollCoverageTier(probs) {
      const r = Math.random();
      if (r < probs.green) return 'green';
      if (r < probs.green + probs.yellow) return 'yellow';
      return 'red';
    }

    _getPlayableTopY() {
      if (this.state.mode === 'drill' || this.state.mode === 'full') {
        const goalLineY = GAME.DRILL_GOAL_LINE_YARD - this.state.yardLine;
        return Math.min(FIELD.PLAYABLE_DEPTH, goalLineY + GAME.DRILL_END_ZONE_DEPTH);
      }
      return FIELD.PLAYABLE_DEPTH;
    }

    _adaptRouteForEndZone(route, goalLineY, endZoneBackY, qbX, qbY, style) {
      const ezCapY = endZoneBackY - 1.25;
      if (!route.some((pt) => pt.y > ezCapY)) {
        return route;
      }

      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
      const adapted = [{ x: route[0].x, y: route[0].y }];

      for (let i = 0; i < route.length - 1; i++) {
        const a = route[i];
        const b = route[i + 1];

        if (b.y <= ezCapY) {
          adapted.push({ x: b.x, y: b.y });
          continue;
        }

        // Segment crosses the back-of-end-zone cap: pause at top of route, then adjust
        const dySeg = b.y - a.y;
        const t = Math.abs(dySeg) > 1e-6 ? clamp((ezCapY - a.y) / dySeg, 0, 1) : 1;
        const topX = clamp(a.x + (b.x - a.x) * t, minX, maxX);
        adapted.push({ x: topX, y: ezCapY, pause: 0.18 });

        if (style === 'side') {
          // Run laterally along the back of the end zone toward open space
          const goRight = topX < FIELD.WIDTH / 2;
          const sideX = goRight
            ? Math.min(maxX - 1.2, topX + 14.0)
            : Math.max(minX + 1.2, topX - 14.0);
          adapted.push({ x: sideX, y: ezCapY });
        } else {
          // Come back toward the QB and settle inside the end zone
          const dx = qbX - topX;
          const dy = qbY - ezCapY;
          const dist = Math.hypot(dx, dy) || 1;
          const workBackDist = 5.2;
          const rawBackX = topX + (dx / dist) * workBackDist;
          const rawBackY = ezCapY + (dy / dist) * workBackDist;
          const minEzY = goalLineY + 1.8;
          const backX = clamp(rawBackX, minX + 1.0, maxX - 1.0);
          const backY = clamp(rawBackY, minEzY, Math.max(minEzY, ezCapY - 2.0));
          adapted.push({ x: backX, y: backY });
        }
        break;
      }

      return adapted;
    }

    _buildTurnPlay(
      isAudible = false,
      targetYardLine = this.state.yardLine,
      targetQbX = this.qb.x,
      requiredFormation = null,
      depthCategory = null,
      forcedPlayId = null
    ) {
      const diffConfig = DIFFICULTIES[this.state.difficulty];
      const isTwoPt = Boolean(
        this.state.mode === 'full' && this.state.full && this.state.full.isTwoPtAttempt
      );
      const playSpec = this._nextPlaySpec(
        isAudible,
        requiredFormation,
        depthCategory,
        forcedPlayId
      );

      // Determine Blitz and pocket timer per difficulty
      let isBlitz =
        diffConfig.blitzChance > 0 && Math.random() < diffConfig.blitzChance;
      let blitzType = isBlitz
        ? Math.random() < DEFENSE.CORNER_BLITZ_CHANCE
          ? 'corner'
          : 'lb'
        : null;
      const baseSack = diffConfig.sackDuration ?? GAME.SACK_DURATION;
      const lbBlitzSack =
        diffConfig.blitzSackDuration ?? (baseSack - DEFENSE.BLITZ_TIME_REDUCTION);
      const blitzSack =
        blitzType === 'corner'
          ? lbBlitzSack - DEFENSE.CORNER_BLITZ_SPEEDUP_SEC
          : lbBlitzSack;
      const sMod = this.state.seasonContext ? this.state.seasonContext.userOffMod : null;
      const minSackFloor = blitzType === 'corner' ? 1.2 : 1.8;
      let sackTimer = Math.max(
        minSackFloor,
        (isBlitz ? blitzSack : baseSack) + (sMod ? sMod.sackTimeDelta : 0)
      );
      let readDelay = Math.max(
        0.25,
        (isBlitz ? DEFENSE.READ_DELAY_BLITZ : DEFENSE.READ_DELAY_NORMAL) +
          (sMod ? sMod.readDelayDelta : 0)
      );

      // In 2-Minute Drill red zone, adapt routes that would run out the back of the end zone
      const isDrill = this.state.mode === 'drill' || this.state.mode === 'full';
      const goalLineY = isDrill ? GAME.DRILL_GOAL_LINE_YARD - targetYardLine : Infinity;
      const endZoneBackY = isDrill ? goalLineY + GAME.DRILL_END_ZONE_DEPTH : Infinity;
      const shouldAdaptEz = isDrill && endZoneBackY <= FIELD.PLAYABLE_DEPTH + 1.25;
      const ezStyleOffset = Math.random() < 0.5 ? 0 : 1;

      const receivers = playSpec.receivers.map((spec, idx) => {
        const wr = !shouldAdaptEz
          ? new Receiver(spec)
          : new Receiver({
              ...spec,
              route: this._adaptRouteForEndZone(
                spec.route,
                goalLineY,
                endZoneBackY,
                targetQbX,
                DEFAULT_QB.y,
                (idx + ezStyleOffset) % 2 === 0 ? 'side' : 'comeback'
              ),
            });
        if (sMod && sMod.wrSpeedMult) {
          wr.speed *= sMod.wrSpeedMult;
        }
        return wr;
      });
      const defenders = [];

      let laserRobot = null;
      if (this.state.superDefender === 'laser_robot') {
        const cfg = SUPER_DEFENDERS.LASER_ROBOT;
        const playableTopY = this._getPlayableTopY();
        const isStrongSide = Math.random() < 0.5;
        const xMin = isStrongSide ? cfg.STRONG_X_MIN : cfg.WEAK_X_MIN;
        const xMax = isStrongSide ? cfg.STRONG_X_MAX : cfg.WEAK_X_MAX;
        const rx = xMin + Math.random() * (xMax - xMin);
        const maxSafeY = Math.max(8, Math.min(cfg.SAFETY_MAX_Y, playableTopY - 2));
        const minSafeY = Math.min(cfg.SAFETY_MIN_Y, maxSafeY);
        const ry = minSafeY + Math.random() * (maxSafeY - minSafeY);
        laserRobot = new LaserRobot(rx, ry);
      }

      const practiceLock =
        this.state.mode === 'practice' && this.state.practiceCoverage !== 'auto'
          ? this.state.practiceCoverage
          : null;

      if (diffConfig.hasCoverage || practiceLock) {
        // 11-player defensive budget: 4 invisible pass rushers leave 7 visible positions.
        // Special defenders (e.g. Laser Robot) occupy 1 of those positions.
        const totalVisibleSlots = DEFENSE.TOTAL_PLAYERS - DEFENSE.BASE_RUSHERS;
        const specialSlots = laserRobot ? 1 : 0;
        let availableSlots = Math.max(0, totalVisibleSlots - specialSlots);

        // On a blitz: with only 3 receivers, defense must rush 6 of 11 (4 invisible + 2 blitzers),
        // leaving only 5 players to defend the receivers. With 4 receivers, 1 blitzer rushes (5 of 11).
        const requiredBlitzers = receivers.length === 3 ? 2 : 1;
        let blitzerCount = 0;
        if (isBlitz) {
          if (availableSlots >= receivers.length + requiredBlitzers) {
            blitzerCount = requiredBlitzers;
            availableSlots -= blitzerCount;
          } else {
            isBlitz = false;
            blitzType = null;
            sackTimer = Math.max(1.8, baseSack + (sMod ? sMod.sackTimeDelta : 0));
            readDelay = DEFENSE.READ_DELAY_NORMAL;
          }
        }

        // Each receiver takes 1 defender, plus 1 extra if double-covered (Red).
        // On a Corner Blitz, keep 1 slot open for a safety to rotate over late onto the open WR.
        const safetyReserve = isBlitz && blitzType === 'corner' && !isTwoPt ? 1 : 0;
        const maxDoublesByBudget = Math.max(0, availableSlots - receivers.length - safetyReserve);

        if (practiceLock) {
          let redAssigned = 0;
          for (const wr of receivers) {
            if (practiceLock === 'red') {
              if (redAssigned < maxDoublesByBudget) {
                wr.coverage = 'red';
                redAssigned += 1;
              } else {
                wr.coverage = 'yellow';
              }
            } else {
              wr.coverage = practiceLock === 'press' ? 'yellow' : practiceLock;
            }
          }
        } else {
          // Roll coverage per receiver capped by both difficulty and remaining 11-man budget.
          // On 2-point conversions, play single coverage on receivers so extra defenders stack the line.
          let redCount = 0;
          const effectiveMaxRed = isTwoPt
            ? 0
            : Math.min(diffConfig.maxRedPerPlay, maxDoublesByBudget);
          const nonRedTotal =
            diffConfig.coverageProbs.yellow + diffConfig.coverageProbs.green;
          const fallbackYellowProb =
            nonRedTotal > 0 ? diffConfig.coverageProbs.yellow / nonRedTotal : 1;
          for (const wr of receivers) {
            let tier = this._rollCoverageTier(diffConfig.coverageProbs);
            if (tier === 'red' && redCount >= effectiveMaxRed) {
              tier = Math.random() < fallbackYellowProb ? 'yellow' : 'green';
            }
            if (tier === 'red') redCount += 1;
            wr.coverage = tier;
          }

          // Tradeoff on Blitz (Medium): guarantee at least one Green receiver
          if (
            isBlitz &&
            diffConfig.blitzGuaranteesGreen &&
            !receivers.some((w) => w.coverage === 'green')
          ) {
            const idx = Math.floor(Math.random() * receivers.length);
            receivers[idx].coverage = 'green';
          }
        }

        const playableTopY = this._getPlayableTopY();

        // Spawn receiver-assigned defenders (LBs/Safeties can cover TEs in man-to-man)
        receivers.forEach((wr, idx) => {
          const isTE = wr.role === 'TE';
          if (wr.coverage === 'green') {
            defenders.push(
              new Defender({
                id: `def-${idx}-zone`,
                receiver: wr,
                role: isTE ? 'lb' : 'cb',
                behavior: 'zone_stay',
                offsetYds: 0,
                startX: wr.x + (Math.random() - 0.5) * 1.4,
                startY: isTE ? 4.5 + Math.random() * 1.2 : 3.4 + Math.random() * 1.5,
              })
            );
          } else if (wr.coverage === 'yellow') {
            const tryPress =
              practiceLock === 'press' ||
              (!practiceLock && !isTE && Math.random() < DEFENSE.PRESS_CHANCE);
            if (tryPress) {
              const pressSucc = clamp(
                DEFENSE.PRESS_SUCCESS_CHANCE + (sMod ? sMod.cbPressDelta : 0),
                0.20,
                0.80
              );
              const bumpSuccess = Math.random() < pressSucc;
              wr.pressOutcome = bumpSuccess ? 'jammed' : 'beat_press';
              defenders.push(
                new Defender({
                  id: `def-${idx}-press`,
                  receiver: wr,
                  role: 'cb',
                  behavior: 'back',
                  offsetYds:
                    (bumpSuccess
                      ? DEFENSE.YELLOW_OFFSET_YDS * 0.9
                      : DEFENSE.PRESS_MISS_OFFSET_YDS) *
                    (sMod ? sMod.cbTightnessMult : 1),
                  startX: wr.x + (Math.random() - 0.5) * 0.5,
                  startY: 1.65,
                })
              );
            } else {
              const isFront = Math.random() < 0.5;
              const teRole = isTE ? (isFront ? 'safety' : 'lb') : 'cb';
              const startY = isTE
                ? isFront
                  ? Math.min(playableTopY - 2, 9.0 + Math.random() * 2.5)
                  : 4.5 + Math.random() * 1.5
                : isFront
                  ? 5.2
                  : 3.2;
              const frontRead = isFront ? this._computeFrontAnticipation(playSpec, sMod) : null;
              defenders.push(
                new Defender({
                  id: `def-${idx}-y`,
                  receiver: wr,
                  role: teRole,
                  behavior: isFront ? 'front' : 'back',
                  offsetYds: DEFENSE.YELLOW_OFFSET_YDS * (sMod ? sMod.cbTightnessMult : 1),
                  startX: wr.x + (Math.random() - 0.5) * 1.0,
                  startY,
                  anticipationChance: frontRead ? frontRead.anticipationChance : undefined,
                  cutReactBaseSec: frontRead ? frontRead.cutReactBaseSec : undefined,
                })
              );
            }
          } else if (wr.coverage === 'red') {
            const tryPress = !practiceLock && !isTE && Math.random() < 0.35;
            const redPressSucc = clamp(
              DEFENSE.PRESS_SUCCESS_CHANCE + (sMod ? sMod.cbPressDelta : 0),
              0.20,
              0.80
            );
            if (tryPress && Math.random() >= redPressSucc) {
              wr.coverage = 'yellow';
              wr.pressOutcome = 'beat_press';
              defenders.push(
                new Defender({
                  id: `def-${idx}-press-miss`,
                  receiver: wr,
                  role: 'cb',
                  behavior: 'back',
                  offsetYds: DEFENSE.PRESS_MISS_OFFSET_YDS,
                  startX: wr.x + (Math.random() - 0.5) * 0.5,
                  startY: 1.65,
                })
              );
            } else {
              if (tryPress) {
                wr.pressOutcome = 'jammed';
              }
              const redFrontRead = this._computeFrontAnticipation(playSpec, sMod);
              defenders.push(
                new Defender({
                  id: `def-${idx}-r-front`,
                  receiver: wr,
                  role: 'safety',
                  behavior: 'front',
                  offsetYds: DEFENSE.RED_FRONT_OFFSET_YDS,
                  startX: clamp(wr.x + (Math.random() - 0.5) * 3.0, 2, FIELD.WIDTH - 2),
                  startY: Math.min(playableTopY - 2, 10.5 + Math.random() * 3.0),
                  anticipationChance: redFrontRead.anticipationChance,
                  cutReactBaseSec: redFrontRead.cutReactBaseSec,
                })
              );
              defenders.push(
                new Defender({
                  id: `def-${idx}-r-back`,
                  receiver: wr,
                  role: isTE ? 'lb' : 'cb',
                  behavior: 'back',
                  offsetYds: DEFENSE.RED_BACK_OFFSET_YDS,
                  startX: wr.x + (Math.random() - 0.5) * 0.8,
                  startY: isTE ? 4.2 + Math.random() * 1.2 : tryPress ? 1.65 : 2.8,
                })
              );
            }
          }
        });

        // Spawn blitzer(s) timed to reach the QB as the blitz clock expires
        let cornerBlitzSide = 0;
        let cornerBlitzOpenWr = null;
        if (blitzerCount > 0) {
          if (blitzType === 'corner') {
            // Corner Blitz: outside corner comes off the edge (may cheat toward the LOS pre-snap)
            const cornerSide = Math.random() < 0.5 ? -1 : 1;
            cornerBlitzSide = cornerSide;
            const sideWrs = receivers.filter((w) =>
              cornerSide < 0 ? w.x < targetQbX : w.x >= targetQbX
            );
            const greenSideWrs = sideWrs.filter((w) => w.coverage === 'green');
            const anyGreenWrs = receivers.filter((w) => w.coverage === 'green');
            if (greenSideWrs.length > 0) {
              cornerBlitzOpenWr = greenSideWrs[0];
            } else if (anyGreenWrs.length > 0) {
              cornerBlitzOpenWr = anyGreenWrs[0];
            } else if (sideWrs.length > 0) {
              cornerBlitzOpenWr = sideWrs.reduce((best, w) =>
                Math.abs(w.x - targetQbX) > Math.abs(best.x - targetQbX) ? w : best
              );
            } else {
              cornerBlitzOpenWr = receivers[0] || null;
            }
            let edgeX;
            if (sideWrs.length > 0) {
              const widest = sideWrs.reduce((best, w) =>
                Math.abs(w.x - targetQbX) > Math.abs(best.x - targetQbX) ? w : best
              );
              edgeX = clamp(
                widest.x + cornerSide * (1.8 + Math.random() * 1.6),
                2.5,
                FIELD.WIDTH - 2.5
              );
            } else {
              edgeX = clamp(
                targetQbX + cornerSide * (14.0 + Math.random() * 4.5),
                2.5,
                FIELD.WIDTH - 2.5
              );
            }
            const startY = 3.2 + Math.random() * 1.3;
            const cornerDef = new Defender({
              id: 'def-corner-blitzer',
              receiver: null,
              role: 'cb',
              behavior: 'blitz',
              startX: edgeX,
              startY,
            });
            cornerDef.blitzVariant = 'corner';
            if (Math.random() < DEFENSE.CORNER_BLITZ_CHEAT_CHANCE) {
              const inwardShift = -cornerSide * (2.2 + Math.random() * 1.4);
              cornerDef.cornerCheat = {
                delay: 0.25 + Math.random() * 0.45,
                targetX: clamp(edgeX + inwardShift, 2.5, FIELD.WIDTH - 2.5),
                targetY: 1.05 + Math.random() * 0.25,
                progress: 0,
              };
            }
            defenders.push(cornerDef);

            // If 2 blitzers are required (3-WR formation), add an opposite-side LB blitzer
            if (blitzerCount >= 2) {
              const oppSide = -cornerSide;
              const blitzX = clamp(
                targetQbX + oppSide * (3.8 + Math.random() * 3.8),
                9.0,
                FIELD.WIDTH - 9.0
              );
              const blitzY = DEFENSE.ZONE_LB_DEPTH_Y + (Math.random() - 0.5) * 1.4;
              const lbDef = new Defender({
                id: 'def-blitzer-1',
                receiver: null,
                role: 'blitzer',
                behavior: 'blitz',
                startX: blitzX,
                startY: blitzY,
              });
              lbDef.blitzVariant = 'lb';
              defenders.push(lbDef);
            }
          } else {
            const sides =
              blitzerCount === 2 ? [-1, 1] : [Math.random() < 0.5 ? -1 : 1];
            sides.forEach((blitzSide, bIdx) => {
              const blitzX = clamp(
                targetQbX + blitzSide * (3.8 + Math.random() * 3.8),
                9.0,
                FIELD.WIDTH - 9.0
              );
              const blitzY = DEFENSE.ZONE_LB_DEPTH_Y + (Math.random() - 0.5) * 1.4;
              const lbDef = new Defender({
                id: blitzerCount === 1 ? 'def-blitzer' : `def-blitzer-${bIdx}`,
                receiver: null,
                role: 'blitzer',
                behavior: 'blitz',
                startX: blitzX,
                startY: blitzY,
              });
              lbDef.blitzVariant = 'lb';
              defenders.push(lbDef);
            });
          }
        }

        // Distribute leftover players (up to the 11-man total) into Linebackers and Safeties playing zone
        const leftoverSlots = Math.max(
          0,
          totalVisibleSlots - specialSlots - defenders.length
        );
        if (leftoverSlots > 0) {
          let numSafeties = 0;
          let numLbs = 0;
          if (isTwoPt) {
            // Goal-line 2-pt front: pack every leftover defender into the box at the line
            numSafeties = 0;
            numLbs = leftoverSlots;
          } else if (leftoverSlots === 1) {
            // Single leftover player lines up as a middle-of-the-field safety
            numSafeties = 1;
          } else if (leftoverSlots === 2) {
            if (Math.random() < 0.6) {
              numSafeties = 1;
              numLbs = 1;
            } else {
              numSafeties = 2;
            }
          } else if (leftoverSlots === 3) {
            if (Math.random() < 0.65) {
              numSafeties = 2;
              numLbs = 1;
            } else {
              numSafeties = 1;
              numLbs = 2;
            }
          } else {
            numSafeties = 2;
            numLbs = leftoverSlots - 2;
          }

          const safetyBaseY = Math.max(
            7.5,
            Math.min(DEFENSE.ZONE_SAFETY_DEPTH_Y, playableTopY - 3.5)
          );
          const lbBaseY = Math.max(
            4.0,
            Math.min(DEFENSE.ZONE_LB_DEPTH_Y, playableTopY - 5.0)
          );

          // Adaptive safety mindset:
          // - Default: 'deep' (trail deeper routes to prevent big plays)
          // - 'run_box': run streak, down-specific run tendency, or short yardage brings a safety into the box
          // - 'jump_short': consecutive short passes bait a safety to jump underneath
          const isShortYardage =
            (this.state.mode === 'full' || this.state.mode === 'drill') &&
            this.state.yardsToGo <= 3;
          const downRunKey = this._getDownRunKeyLevel(this.state.down);
          const wantBoxSafety =
            !practiceLock &&
            (this.state.runStreak >= 2 ||
              downRunKey >= 0.8 ||
              (downRunKey >= 0.35 && Math.random() < downRunKey) ||
              (isShortYardage && Math.random() < 0.72) ||
              (this.state.runStreak >= 1 && Math.random() < 0.35));
          const wantTwoBoxSafeties = !practiceLock && downRunKey >= 0.85 && Math.random() < 0.6;
          const wantJumpShort =
            !practiceLock &&
            !wantBoxSafety &&
            this.state.shortPassStreak >= 2 &&
            Math.random() < (this.state.shortPassStreak >= 3 ? 0.72 : 0.50);
          const boxSafetyY = Math.max(
            5.0,
            Math.min(DEFENSE.ZONE_SAFETY_BOX_DEPTH_Y - downRunKey * 1.1, playableTopY - 4.0)
          );

          if (numSafeties === 1) {
            const useCornerHelp =
              !practiceLock && blitzType === 'corner' && Boolean(cornerBlitzOpenWr);
            const safetyMode = useCornerHelp
              ? 'corner_blitz_help'
              : wantBoxSafety
              ? 'run_box'
              : wantJumpShort
              ? 'jump_short'
              : 'deep';
            const sy =
              safetyMode === 'run_box'
                ? boxSafetyY + (Math.random() - 0.5) * 1.4
                : safetyMode === 'corner_blitz_help'
                ? Math.min(safetyBaseY, 12.5 + Math.random() * 1.8)
                : safetyBaseY + (Math.random() - 0.5) * 1.6;
            defenders.push(
              new Defender({
                id: 'def-safety-mid',
                receiver: null,
                role: 'safety',
                behavior: 'zone',
                safetyMode,
                safetySide: 'mid',
                blitzHelpWr: useCornerHelp ? cornerBlitzOpenWr : null,
                blitzHelpDelay: useCornerHelp ? 0.32 + Math.random() * 0.22 : 0,
                startX: FIELD.WIDTH / 2 + (Math.random() - 0.5) * 1.6,
                startY: sy,
              })
            );
          } else if (numSafeties >= 2) {
            const safetyXs = [
              16.5 + (Math.random() - 0.5) * 2.5,
              FIELD.WIDTH - 16.5 + (Math.random() - 0.5) * 2.5,
            ];
            const useCornerHelp =
              !practiceLock && blitzType === 'corner' && Boolean(cornerBlitzOpenWr);
            const cornerHelpIdx = useCornerHelp
              ? cornerBlitzOpenWr.x < FIELD.WIDTH / 2
                ? 0
                : 1
              : -1;
            const boxIdx = wantBoxSafety ? (Math.random() < 0.5 ? 0 : 1) : -1;
            const jumpIdx = wantJumpShort ? (Math.random() < 0.5 ? 0 : 1) : -1;
            safetyXs.forEach((sx, sIdx) => {
              const isHelpSafety = sIdx === cornerHelpIdx;
              const safetyMode = isHelpSafety
                ? 'corner_blitz_help'
                : wantTwoBoxSafeties || sIdx === boxIdx
                ? 'run_box'
                : sIdx === jumpIdx
                ? 'jump_short'
                : 'deep';
              const sy =
                safetyMode === 'run_box'
                  ? boxSafetyY + (Math.random() - 0.5) * 1.4
                  : isHelpSafety
                  ? Math.min(safetyBaseY, 12.5 + Math.random() * 1.8)
                  : safetyBaseY + (Math.random() - 0.5) * 1.6;
              defenders.push(
                new Defender({
                  id: `def-safety-${sIdx}`,
                  receiver: null,
                  role: 'safety',
                  behavior: 'zone',
                  safetyMode,
                  safetySide: sIdx === 0 ? 'left' : 'right',
                  blitzHelpWr: isHelpSafety ? cornerBlitzOpenWr : null,
                  blitzHelpDelay: isHelpSafety ? 0.32 + Math.random() * 0.22 : 0,
                  startX: sx,
                  startY: sy,
                })
              );
            });
          }

          const lbXs = isTwoPt
            ? Array.from({ length: numLbs }, (_, i) => {
                const span = Math.min(20, Math.max(8, numLbs * 5.2));
                const frac = numLbs === 1 ? 0.5 : i / (numLbs - 1);
                return clamp(
                  targetQbX - span / 2 + frac * span + (Math.random() - 0.5) * 0.9,
                  8.0,
                  FIELD.WIDTH - 8.0
                );
              })
            : numLbs === 1
              ? [FIELD.WIDTH / 2 + (Math.random() - 0.5) * 4.0]
              : numLbs === 2
                ? [
                    20.0 + (Math.random() - 0.5) * 2.2,
                    FIELD.WIDTH - 20.0 + (Math.random() - 0.5) * 2.2,
                  ]
                : [
                    17.5 + (Math.random() - 0.5) * 1.8,
                    FIELD.WIDTH / 2 + (Math.random() - 0.5) * 1.6,
                    FIELD.WIDTH - 17.5 + (Math.random() - 0.5) * 1.8,
                  ];
          const effectiveLbY = isTwoPt
            ? 2.1
            : Math.max(2.6, lbBaseY - downRunKey * 1.4);
          for (let lIdx = 0; lIdx < numLbs; lIdx++) {
            defenders.push(
              new Defender({
                id: `def-lb-${lIdx}`,
                receiver: null,
                role: 'lb',
                behavior: 'zone',
                startX: lbXs[lIdx % lbXs.length],
                startY: effectiveLbY + (Math.random() - 0.5) * (isTwoPt ? 0.6 : 1.2),
              })
            );
          }
        }
      }

      // Spawn Running Back in shotgun backfield for RPO handoff option
      const rbSide = targetQbX > FIELD.WIDTH / 2 ? -1 : targetQbX < FIELD.WIDTH / 2 ? 1 : Math.random() < 0.5 ? -1 : 1;
      const rb = {
        x: clamp(targetQbX + rbSide * 2.7, FIELD.SIDELINE_INBOUND_PAD + 1, FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD - 1),
        y: DEFAULT_QB.y - 0.45,
        startX: clamp(targetQbX + rbSide * 2.7, FIELD.SIDELINE_INBOUND_PAD + 1, FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD - 1),
        startY: DEFAULT_QB.y - 0.45,
        meshDir: -rbSide,
        radius: RPO.RB_RADIUS,
        rpoOpen: false,
        inPassPro: false,
      };

      return { playSpec, isBlitz, blitzType: isBlitz ? blitzType : null, sackTimer, readDelay, receivers, defenders, laserRobot, rb };
    }

    _applyTurnPlay(playData, shouldAnnounce = false) {
      this.state.phase = 'PRE_SNAP';
      if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
      this._hideIncompleteInfo();
      this._resetCamera(false);
      this.qb.y = DEFAULT_QB.y;
      if (this.state.mode === 'practice') {
        this.qb.x = DEFAULT_QB.x;
      }
      this.state.playName = playData.playSpec.name;
      this.state.playFormation = playData.playSpec.formation || null;
      this.state.currentPlayDepth = this._getPlayDepthCategory(playData.playSpec);
      this.state.ball = null;
      this.state.yac = null;
      this.state.rb = playData.rb || null;
      this.state.run = null;
      this.state.targetPoint = null;
      this.state.throwCharge = null;
      this.state.lastResult = null;
      this.state.hurryUp = null;
      this.state.postSnapElapsed = 0;
      this.state.coverageRevealed = false;
      this.state.pumpFakeUsed = false;
      this.state.pumpFakeRecovery = 0;
      this.state.pumpFakeFx = null;
      this._lastCountdownTick = null;

      this.state.isBlitz = playData.isBlitz;
      this.state.blitzType = playData.blitzType || null;
      this.state.sackTimer = playData.sackTimer;
      this.state.readDelay = playData.readDelay;
      this.state.receivers = playData.receivers;
      this.state.defenders = playData.defenders;
      this.state.laserRobot = playData.laserRobot || null;
      this.state.laserFx = null;
      this._updateHUD();
      this._syncAmbientTension();
      if (shouldAnnounce) {
        this._announceCurrentDown();
      }
    }

    _setupTurn(
      isAudible = false,
      requiredFormation = null,
      depthCategory = null,
      forcedPlayId = null
    ) {
      if (!isAudible) {
        this._rollTurnWind();
        if (this.state.mode === 'full') {
          this.state.audiblesRemaining = FULL_GAME.AUDIBLES_PER_PLAY;
        }
      }
      const playData = this._buildTurnPlay(
        isAudible,
        this.state.yardLine,
        this.qb.x,
        requiredFormation,
        depthCategory,
        forcedPlayId
      );
      this._applyTurnPlay(playData, !isAudible);
    }

    _startHurryUp(adv) {
      this._rollTurnWind();
      if (this.state.mode === 'full') {
        this.state.audiblesRemaining = FULL_GAME.AUDIBLES_PER_PLAY;
      }
      // Keep the same personnel grouping while the clock is running
      const nextPlay = this._buildTurnPlay(
        false,
        adv.nextYardLine,
        adv.nextQbX,
        this.state.playFormation
      );
      const oldYardLine = this.state.yardLine;
      const prevReceivers = this.state.receivers;
      const prevDefenders = this.state.defenders;
      const prevLaser = this.state.laserRobot;

      // Match previous players to next play's spots by role (WR->WR, TE->TE), left-to-right
      const assignByRole = (role) => {
        const prevRole = prevReceivers
          .filter((r) => r.role === role)
          .sort((a, b) => a.x - b.x);
        const nextRole = nextPlay.receivers
          .filter((r) => r.role === role)
          .sort((a, b) => a.route[0].x - b.route[0].x);

        nextRole.forEach((wr, idx) => {
          const prev = prevRole[idx] || prevRole[prevRole.length - 1];
          wr._huAbsX = prev ? prev.x : this.qb.x;
          wr._huAbsY = oldYardLine + (prev ? prev.y : 0);
          wr._huTargetAbsX = wr.route[0].x;
          wr._huTargetAbsY = adv.nextYardLine;
          wr.x = wr._huAbsX;
          wr.y = wr._huAbsY - oldYardLine;
        });
      };
      assignByRole('WR');
      assignByRole('TE');

      const qbAbs = {
        x: this.qb.x,
        y: oldYardLine + this.qb.y,
        targetX: adv.nextQbX,
        targetY: adv.nextYardLine + DEFAULT_QB.y,
      };

      // Pair defenders left-to-right from previous play so they hustle realistically (and can get caught out of position!)
      const sortedPrevDefs = prevDefenders.slice().sort((a, b) => a.x - b.x);
      const sortedNextDefs = nextPlay.defenders.slice().sort((a, b) => a.startX - b.startX);
      const defStates = sortedNextDefs.map((def, i) => {
        const prev = sortedPrevDefs[i] || sortedPrevDefs[sortedPrevDefs.length - 1];
        const absX = prev ? prev.x : def.startX;
        const absY = oldYardLine + (prev ? prev.y : def.startY + 6);
        const targetAbsY = adv.nextYardLine + def.startY;
        def.x = absX;
        def.y = absY - oldYardLine;
        return { def, absX, absY, targetAbsX: def.startX, targetAbsY };
      });

      // Laser Robot also glides smoothly from its previous safety spot toward its new spot
      let laserState = null;
      if (nextPlay.laserRobot) {
        const nextLaser = nextPlay.laserRobot;
        const absX = prevLaser ? prevLaser.x : nextLaser.x;
        const absY = prevLaser
          ? oldYardLine + prevLaser.y
          : adv.nextYardLine + nextLaser.y;
        const targetAbsX = nextLaser.x;
        const targetAbsY = adv.nextYardLine + nextLaser.y;
        if (prevLaser) {
          nextLaser.angle = prevLaser.angle;
          nextLaser.targetAngle = prevLaser.targetAngle;
        }
        nextLaser.x = absX;
        nextLaser.y = absY - oldYardLine;
        laserState = {
          robot: nextLaser,
          absX,
          absY,
          targetAbsX,
          targetAbsY,
          finalLocalX: targetAbsX,
          finalLocalY: targetAbsY - adv.nextYardLine,
        };
      }

      this.state.phase = 'HURRY_UP';
      this._resetCamera(false);
      this.state.ball = null;
      this.state.yac = null;
      this.state.targetPoint = null;
      this.state.throwCharge = null;
      this.state.lastResult = null;
      this.state.coverageRevealed = false;
      this.state.receivers = nextPlay.receivers;
      this.state.defenders = nextPlay.defenders;
      this.state.laserRobot = nextPlay.laserRobot || null;
      this.state.laserFx = null;
      this.state.hurryUp = {
        adv,
        nextPlay,
        oldYardLine,
        targetYardLine: adv.nextYardLine,
        qbAbs,
        defStates,
        laserState,
        newLosY: adv.nextYardLine - oldYardLine,
        settleTimer: GAME.DRILL_HURRY_UP_SET_DELAY_SEC || 2.0,
        qbTarget: { x: adv.nextQbX, y: adv.nextYardLine - oldYardLine + DEFAULT_QB.y },
        wrTargets: nextPlay.receivers.map((wr) => ({
          x: wr._huTargetAbsX,
          y: adv.nextYardLine - oldYardLine,
        })),
      };
      this._updateHUD();
    }

    _updateHurryUp(dt) {
      const hu = this.state.hurryUp;
      if (!hu) return;

      const moveAbs = (pos, tx, ty, speed) => {
        const dx = tx - pos.x;
        const dy = ty - pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 0.08) {
          pos.x = tx;
          pos.y = ty;
          return true;
        }
        const step = Math.min(dist, speed * dt);
        pos.x += (dx / dist) * step;
        pos.y += (dy / dist) * step;
        return dist - step <= 0.08;
      };

      const qbArrived = moveAbs(
        hu.qbAbs,
        hu.qbAbs.targetX,
        hu.qbAbs.targetY,
        GAME.DRILL_HURRY_UP_SPEED
      );

      let allWrsArrived = true;
      for (const wr of hu.nextPlay.receivers) {
        const pt = { x: wr._huAbsX, y: wr._huAbsY };
        const arrived = moveAbs(
          pt,
          wr._huTargetAbsX,
          wr._huTargetAbsY,
          GAME.DRILL_HURRY_UP_SPEED * 1.08
        );
        wr._huAbsX = pt.x;
        wr._huAbsY = pt.y;
        if (!arrived) allWrsArrived = false;
      }

      // Defenders hustle back at up to their actual run speed (never faster!):
      // offside defenders (especially blitzers) sprint at full run speed to get back onside,
      // while onside defenders hustle briskly so far-away players can still be caught out of position.
      for (const ds of hu.defStates) {
        const pt = { x: ds.absX, y: ds.absY };
        const maxRunSpeed = ds.def.speed || DEFENSE.ZONE_LB_SPEED;
        const isOffside =
          ds.absY < hu.targetYardLine + (ds.def.behavior === 'blitz' ? 2.2 : 0.9);
        const defHustleSpeed = isOffside
          ? maxRunSpeed
          : Math.min(maxRunSpeed, maxRunSpeed * 0.78);
        moveAbs(pt, ds.targetAbsX, ds.targetAbsY, defHustleSpeed);
        ds.absX = pt.x;
        ds.absY = pt.y;
      }

      if (hu.laserState) {
        const ls = hu.laserState;
        const pt = { x: ls.absX, y: ls.absY };
        moveAbs(pt, ls.targetAbsX, ls.targetAbsY, GAME.DRILL_HURRY_UP_SPEED * 0.85);
        ls.absX = pt.x;
        ls.absY = pt.y;
        ls.robot.update(dt / GAME.DRILL_HURRY_UP_TIME_SCALE);
      }

      // Smoothly scroll yardLine upfield so the new LOS glides seamlessly into y = 0 (no jump)
      const desiredYardLine = clamp(
        hu.qbAbs.y - DEFAULT_QB.y,
        hu.oldYardLine,
        hu.targetYardLine
      );
      const scrollAlpha = 1 - Math.exp(-5.5 * dt);
      this.state.yardLine += (desiredYardLine - this.state.yardLine) * scrollAlpha;
      if (Math.abs(hu.targetYardLine - this.state.yardLine) < 0.05 && qbArrived) {
        this.state.yardLine = hu.targetYardLine;
      }

      // Project all absolute positions into current scrolling local-Y coordinates
      const curYL = this.state.yardLine;
      this.qb.x = hu.qbAbs.x;
      this.qb.y = hu.qbAbs.y - curYL;
      for (const wr of hu.nextPlay.receivers) {
        wr.x = wr._huAbsX;
        wr.y = wr._huAbsY - curYL;
      }
      for (const ds of hu.defStates) {
        ds.def.x = ds.absX;
        ds.def.y = ds.absY - curYL;
      }
      if (hu.laserState) {
        hu.laserState.robot.x = hu.laserState.absX;
        hu.laserState.robot.y = hu.laserState.absY - curYL;
      }

      hu.newLosY = hu.targetYardLine - curYL;
      hu.qbTarget = { x: hu.qbAbs.targetX, y: hu.qbAbs.targetY - curYL };
      hu.wrTargets = hu.nextPlay.receivers.map((wr) => ({
        x: wr._huTargetAbsX,
        y: hu.targetYardLine - curYL,
      }));

      const scrollSettled = Math.abs(hu.targetYardLine - curYL) <= 0.12;
      if (qbArrived && allWrsArrived && scrollSettled) {
        if (hu.settleTimer > 0) {
          hu.settleTimer = Math.max(0, hu.settleTimer - dt);
          return;
        }
        // Offense is set — keep defenders & Laser Robot at their actual hustled spots (zero popping!)
        this.state.yardLine = hu.targetYardLine;
        this.state.down = hu.adv.nextDown;
        this.state.yardsToGo = hu.adv.nextYardsToGo;
        this.state.downDistanceText = formatDownDistance(
          this.state.down,
          this.state.yardsToGo,
          this.state.yardLine
        );
        this.qb.x = hu.adv.nextQbX;
        this.qb.y = DEFAULT_QB.y;

        for (const wr of hu.nextPlay.receivers) {
          const savedPress = wr.pressOutcome;
          wr.reset();
          wr.pressOutcome = savedPress;
        }
        for (const ds of hu.defStates) {
          ds.def.x = ds.absX;
          ds.def.y = ds.absY - hu.targetYardLine;
          ds.def._preSnapTarget = { x: ds.def.startX, y: ds.def.startY };
          ds.def.resetThrowState();
        }
        if (hu.laserState) {
          const ls = hu.laserState;
          ls.robot.x = ls.absX;
          ls.robot.y = ls.absY - hu.targetYardLine;
          ls.robot._preSnapTarget = { x: ls.finalLocalX, y: ls.finalLocalY };
        }

        this.state.pendingDrillAdvance = null;
        this.state.turn += 1;
        this._applyTurnPlay(hu.nextPlay, true);
        if (this.state.mode === 'full') this._saveFullGame();
      }
    }

    _updateHUD() {
      if (this.state.phase === 'MENU') {
        this._hideInGameHUD();
        return;
      }
      this._showInGameHUD();
      const diffLabel = DIFFICULTIES[this.state.difficulty].label;
      if (this.state.mode === 'classic') {
        this.hudTurnEl.textContent = `TURN ${this.state.turn} OF ${this.state.totalTurns}`;
      } else if (this.state.mode === 'full' && this.state.full) {
        const f = this.state.full;
        this.state.downDistanceText = f.isTwoPtAttempt
          ? '2-PT TRY'
          : formatDownDistance(this.state.down, this.state.yardsToGo, this.state.yardLine);
        const spotText = f.isTwoPtAttempt ? 'OPP 2' : formatYardLine(this.state.yardLine);
        this.hudTurnEl.textContent = `${this.state.downDistanceText}  •  ${spotText}  •  TO: ${f.playerTimeouts}`;
      } else if (this.state.mode === 'drill') {
        this.state.downDistanceText = formatDownDistance(
          this.state.down,
          this.state.yardsToGo,
          this.state.yardLine
        );
        const tdLabel = `${this.state.touchdowns} TD${this.state.touchdowns === 1 ? '' : 'S'}`;
        this.hudTurnEl.textContent = `${this.state.downDistanceText}  •  ${formatYardLine(this.state.yardLine)}  •  ${tdLabel}`;
      } else {
        this.hudTurnEl.textContent = `PRACTICE #${this.state.turn}`;
      }

      this.hudModeEl.textContent = '';
      if (this.state.mode === 'full' && this.state.full) {
        this.hudScoreEl.textContent = `YOU ${this.state.full.playerScore} – ${this.state.full.cpuScore} CPU`;
      } else {
        this.hudScoreEl.textContent = `SCORE: ${formatNumber(this.state.score)}`;
      }

      const audibleLabel =
        this.state.mode === 'practice'
          ? 'AUDIBLE'
          : `AUDIBLE (${this.state.audiblesRemaining})`;
      const audibleDisabled =
        this.state.phase !== 'PRE_SNAP' || this.state.audiblesRemaining <= 0;

      this.hudAudibleBtn.textContent = `${audibleLabel} [A]`;
      this.hudAudibleBtn.disabled = audibleDisabled;
      if (this.mobileAudibleBtn) {
        this.mobileAudibleBtn.textContent = audibleLabel;
        this.mobileAudibleBtn.disabled = audibleDisabled;
      }

      // Full Game pre-snap tactical buttons (Kick FG, Spike, Kneel)
      const isFullPreSnap =
        this.state.mode === 'full' &&
        this.state.full &&
        this.state.phase === 'PRE_SNAP' &&
        !this.state.full.isTwoPtAttempt;
      const fgDist = 100 - this.state.yardLine + FULL_GAME.FG_SNAP_HOLD_YDS;
      const showFg = isFullPreSnap && fgDist <= FULL_GAME.MAX_FG_RANGE_YDS;
      const showSpike =
        isFullPreSnap &&
        this.state.down <= 3 &&
        (this.state.full.clockRunning || this._isFullHurryUpWindow());
      const showKneel = isFullPreSnap && this.state.down <= 4;

      if (this.hudFgBtn) {
        this.hudFgBtn.classList.toggle('hidden', !showFg);
        if (showFg) this.hudFgBtn.textContent = `FG (${fgDist}Y)`;
      }
      if (this.mobileFgBtn) {
        this.mobileFgBtn.classList.toggle('hidden', !showFg);
        if (showFg) this.mobileFgBtn.textContent = `FG (${fgDist}Y)`;
      }
      if (this.hudSpikeBtn) this.hudSpikeBtn.classList.toggle('hidden', !showSpike);
      if (this.mobileSpikeBtn) this.mobileSpikeBtn.classList.toggle('hidden', !showSpike);
      if (this.hudKneelBtn) this.hudKneelBtn.classList.toggle('hidden', !showKneel);
      if (this.mobileKneelBtn) this.mobileKneelBtn.classList.toggle('hidden', !showKneel);

      const showRunHandoff =
        this.state.phase === 'PLAYING' &&
        Boolean(this.state.rb && this.state.rb.rpoOpen);
      const showScramble = this._canQbScramble();
      const showRunTiming =
        this.state.phase === 'RPO_RUN' &&
        Boolean(this.state.run && this.state.run.stage === 'TIMING');
      const showJukeTiming =
        this.state.phase === 'RPO_RUN' &&
        Boolean(this.state.run && this.state.run.stage === 'JUKE_TIMING');
      const showRunBtn = showRunHandoff || showScramble || showRunTiming || showJukeTiming;
      const runBtnLabel = showJukeTiming
        ? 'JUKE!'
        : showRunTiming
        ? 'HIT HOLE!'
        : showScramble
        ? 'SCRAMBLE'
        : 'HANDOFF';
      const hudRunBtnLabel = showJukeTiming
        ? 'JUKE! [SPACE]'
        : showRunTiming
        ? 'HIT HOLE! [SPACE]'
        : showScramble
        ? 'SCRAMBLE [H]'
        : 'HANDOFF [H]';
      const runBtnDisabled = !showRunBtn;
      if (this.hudRunBtn) {
        this.hudRunBtn.classList.toggle('hidden', !showRunBtn);
        this.hudRunBtn.textContent = hudRunBtnLabel;
        this.hudRunBtn.disabled = runBtnDisabled;
      }
      if (this.mobileRunBtn) {
        this.mobileRunBtn.classList.toggle('hidden', !showRunBtn);
        this.mobileRunBtn.textContent = runBtnLabel;
        this.mobileRunBtn.disabled = runBtnDisabled;
      }

      const showPump =
        this.state.phase === 'PLAYING' && this.state.defenders.length > 0;
      const pumpDisabled = !showPump || this.state.pumpFakeUsed;
      if (this.hudPumpBtn) {
        this.hudPumpBtn.classList.toggle('hidden', !showPump);
        this.hudPumpBtn.disabled = pumpDisabled;
      }
      if (this.mobilePumpBtn) {
        this.mobilePumpBtn.disabled = pumpDisabled;
      }

      if (this.state.mode === 'drill' || this.state.mode === 'full') {
        this._updateDrillClockHUD();
      }
    }

    _updateDrillClockHUD() {
      if (this.state.mode === 'full' && this.state.full) {
        const f = this.state.full;
        const modalOpen =
          (this.decisionOverlayEl && !this.decisionOverlayEl.classList.contains('hidden')) ||
          (this.cpuDriveOverlayEl && !this.cpuDriveOverlayEl.classList.contains('hidden'));
        const clockActive =
          f.clockRunning &&
          !f.isTwoPtAttempt &&
          !modalOpen &&
          this.state.phase !== 'TURN_RESULT' &&
          this.state.phase !== 'MENU' &&
          this.state.phase !== 'GAME_OVER';
        const isUnderTwoMin =
          (f.quarter === 2 || f.quarter >= 4) && f.clockSec <= FULL_GAME.TWO_MIN_WARNING;
        const qLabel = f.quarter <= 4 ? `Q${f.quarter}` : 'OT';
        this.hudClockEl.textContent = isUnderTwoMin
          ? `${qLabel} ${formatClock(f.clockSec)} • 2M`
          : `${qLabel} ${formatClock(f.clockSec)}`;
        this.hudClockEl.classList.toggle('stopped', !clockActive && !isUnderTwoMin);
        this.hudClockEl.classList.toggle('two-min', isUnderTwoMin);
        const isUrgent = clockActive && f.clockSec <= 15;
        this.hudClockEl.classList.toggle('urgent', isUrgent);
        const shouldPulse =
          clockActive && !isUrgent && this.state.phase === 'PRE_SNAP';
        this.hudClockEl.classList.toggle('running-pulse', shouldPulse);
        if (
          this.playCallOverlayEl &&
          !this.playCallOverlayEl.classList.contains('hidden')
        ) {
          this._syncPlayCallHeaderAndFooter();
        }
        return;
      }
      const clockActive =
        this.state.drillClockRunning && this.state.phase !== 'TURN_RESULT';
      this.hudClockEl.textContent = formatClock(this.state.drillClock);
      this.hudClockEl.classList.remove('two-min');
      this.hudClockEl.classList.toggle('stopped', !clockActive);
      const isUrgent = clockActive && this.state.drillClock <= 15;
      this.hudClockEl.classList.toggle('urgent', isUrgent);
      const shouldPulse =
        clockActive && !isUrgent && this.state.phase === 'PRE_SNAP';
      this.hudClockEl.classList.toggle('running-pulse', shouldPulse);
    }

    _triggerSnap() {
      if (this.state.paused) return;
      if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
      this.state.phase = 'PLAYING';
      this.state.postSnapElapsed = 0;
      this.state.coverageRevealed = false;
      this.state.snapTimestamp = performance.now();
      // If a blitzing corner cheated toward the LOS pre-snap, apply their extra 0.1s head start
      if (this.state.isBlitz && this.state.blitzType === 'corner') {
        const cheated = this.state.defenders.some(
          (d) =>
            d.behavior === 'blitz' &&
            d.blitzVariant === 'corner' &&
            d.cornerCheat &&
            d.cornerCheat.progress > 0.05
        );
        if (cheated) {
          this.state.sackTimer = Math.max(
            1.1,
            this.state.sackTimer - DEFENSE.CORNER_BLITZ_CHEAT_BONUS_SEC
          );
        }
      }
      this._lastCountdownTick = Math.ceil(this.state.sackTimer);
      for (const def of this.state.defenders) {
        def._preSnapTarget = null;
        if (def.behavior === 'blitz') {
          def.initBlitz(this.qb, this.state.sackTimer);
        }
      }
      if (this.state.laserRobot) {
        this.state.laserRobot._preSnapTarget = null;
      }

      if (this.state.mode === 'drill') {
        this.state.drillClockRunning = true;
      } else if (this.state.mode === 'full' && this.state.full && !this.state.full.isTwoPtAttempt) {
        this.state.full.clockRunning = true;
        this.state.full.playClockBurned = 0;
      }

      // Apply press-coverage jam slowdown to any jammed receivers
      for (const wr of this.state.receivers) {
        if (wr.pressOutcome === 'jammed') {
          wr.jamDuration = DEFENSE.PRESS_JAM_DURATION;
          wr.jamTimer = DEFENSE.PRESS_JAM_DURATION;
        }
      }

      if (this.state.rb) {
        this.state.rb.rpoOpen = true;
        this.state.rb.inPassPro = false;
      }

      this.audio.playSnap(this.state.isBlitz);
      if (this.state.isBlitz) {
        this._triggerFx({ flashColor: 'rgba(239, 68, 68, 0.22)' });
      }
      this._updateHUD();
    }

    _advanceAfterResult() {
      const now = performance.now();
      if (
        now - this.state.resultTimestamp < GAME.RESULT_DEBOUNCE_MS ||
        now < (this.state.jukeDismissLockoutUntil || 0)
      ) {
        return;
      }
      this._hideIncompleteInfo();
      if (this.state.mode === 'classic' && this.state.turn >= this.state.totalTurns) {
        this._showEndScreen();
      } else if (this.state.mode === 'full' && this.state.full) {
        this._advanceFullAfterResult();
      } else if (this.state.mode === 'drill') {
        if (this.state.drillEndReason || this.state.drillClock <= 0) {
          if (!this.state.drillEndReason && this.state.drillClock <= 0) {
            this.state.drillEndReason = 'TIME EXPIRED';
          }
          this._showEndScreen();
          return;
        }
        const adv = this.state.pendingDrillAdvance;
        if (adv && adv.isTouchdown) {
          // Restart fresh drive from own 20 (1st & 10) with remaining clock
          this.state.yardLine = GAME.DRILL_START_YARD;
          this.state.down = 1;
          this.state.yardsToGo = 10;
          this.qb.x = DEFAULT_QB.x;
          this.qb.y = DEFAULT_QB.y;
          this.state.pendingDrillAdvance = null;
          this.state.turn += 1;
          this._setupTurn(false);
          if (this._shouldOpenPlayCall()) {
            this._openPlayCallModal();
          }
        } else if (adv && adv.needsHurryUp) {
          // In-bounds completion: players hustle to new LOS while clock ticks
          this._startHurryUp(adv);
        } else if (adv) {
          // Sideline completion or non-hurry-up play: update LOS & down/distance immediately
          this.state.yardLine = adv.nextYardLine;
          this.state.down = adv.nextDown;
          this.state.yardsToGo = adv.nextYardsToGo;
          this.qb.x = adv.nextQbX;
          this.qb.y = DEFAULT_QB.y;
          this.state.pendingDrillAdvance = null;
          this.state.turn += 1;
          this._setupTurn(false);
          if (this._shouldOpenPlayCall()) {
            this._openPlayCallModal();
          }
        } else {
          this.state.turn += 1;
          this._setupTurn(false);
          if (this._shouldOpenPlayCall()) {
            this._openPlayCallModal();
          }
        }
      } else {
        this.state.turn += 1;
        this._setupTurn(false);
      }
    }

    _handlePumpFake(e) {
      const pt = this._getWorldPointFromEvent(e);
      this._triggerPumpFake(pt.x, pt.y);
    }

    _triggerPumpFake(targetX, targetY) {
      const now = performance.now();
      if (
        this.state.paused ||
        this.state.phase !== 'PLAYING' ||
        this.state.pumpFakeUsed ||
        this.state.throwCharge ||
        now - this.state.snapTimestamp < GAME.SNAP_DEBOUNCE_MS
      ) {
        return;
      }

      this.state.pumpFakeUsed = true;
      this.state.pumpFakeRecovery = GAME.PUMP_FAKE_RECOVERY_SEC;
      this.state.pumpFakeFx = {
        timer: 0.45,
        duration: 0.45,
        targetX,
        targetY,
      };

      const diffConfig = DIFFICULTIES[this.state.difficulty] || DIFFICULTIES.medium;
      const biteChance = diffConfig.pumpBiteChance ?? 0.5;

      for (const def of this.state.defenders) {
        if (def.behavior === 'zone_stay' || def.behavior === 'blitz') continue;

        // Defenders only risk biting on a pump fake if the receiver they cover is making a cut
        let coveredWr = null;
        if (def.behavior === 'zone') {
          if (def.zoneTargetWr) {
            coveredWr = def.zoneTargetWr;
          } else {
            let bestDist = (def.zoneRadius || 9) * 1.25;
            for (const wr of this.state.receivers) {
              const d = Math.hypot(wr.x - def.x, wr.y - def.y);
              if (d < bestDist) {
                bestDist = d;
                coveredWr = wr;
              }
            }
          }
        } else {
          coveredWr = def.receiver;
        }

        if (!coveredWr || !coveredWr.isMakingCut()) continue;

        if (Math.random() < biteChance) {
          def.applyPumpFakeBite();
        }
      }

      this.audio.playPumpFake();
      this._updateHUD();
    }

    _handlePointerDown(e) {
      const now = performance.now();
      const { phase } = this.state;

      if (phase === 'PRE_SNAP') {
        this._triggerSnap();
        return;
      }

      if (phase === 'PLAYING') {
        // 175ms click-debounce lockout after snap + short pump-fake recovery
        if (
          now - this.state.snapTimestamp < GAME.SNAP_DEBOUNCE_MS ||
          this.state.pumpFakeRecovery > 0
        ) {
          return;
        }
        const pt = this._getWorldPointFromEvent(e);
        // Backfield click (behind LOS): start the run (RPO handoff or QB scramble) and never throw here
        if (pt.y < 0) {
          if (this.state.rb && this.state.rb.rpoOpen) {
            this._triggerRpoHandoff();
          } else if (this._canQbScramble()) {
            this._triggerQbScramble();
          }
          return;
        }
        // RPO Handoff: clicking/tapping on or near the RB while RPO window is open
        if (this.state.rb && this.state.rb.rpoOpen) {
          const distToRb = Math.hypot(pt.x - this.state.rb.x, pt.y - this.state.rb.y);
          if (distToRb <= RPO.RB_CLICK_RADIUS_YDS) {
            this._triggerRpoHandoff();
            return;
          }
        }
        // QB Scramble: after RPO window closes, clicking/tapping on or near the QB tucks and runs
        if (this._canQbScramble()) {
          const distToQb = Math.hypot(pt.x - this.qb.x, pt.y - this.qb.y);
          if (distToQb <= RPO.RB_CLICK_RADIUS_YDS) {
            this._triggerQbScramble();
            return;
          }
        }
        this.state.throwCharge = {
          startTime: now,
          x: pt.x,
          y: pt.y,
          loft: 0,
        };
        return;
      }

      if (phase === 'RPO_RUN' && this.state.run) {
        const run = this.state.run;
        if (run.stage === 'GAP_SELECT') {
          const pt = this._getWorldPointFromEvent(e);
          // Pick whichever of the 3 lanes (left / mid / right) is closest horizontally to the click
          let bestLane = run.lanes[1];
          let bestDx = Infinity;
          for (const lane of run.lanes) {
            const dx = Math.abs(pt.x - lane.x);
            if (dx < bestDx) {
              bestDx = dx;
              bestLane = lane;
            }
          }
          this._selectRunGap(bestLane.id, false);
        }
        // Note: TIMING lock is handled globally via window pointerdown so tapping anywhere on screen works
        return;
      }

      if (phase === 'TURN_RESULT') {
        this._advanceAfterResult();
      }
    }

    _canQbScramble() {
      return (
        !this.state.paused &&
        this.state.phase === 'PLAYING' &&
        !this.state.throwCharge &&
        (!this.state.rb || !this.state.rb.rpoOpen) &&
        this.state.sackTimer > 0.35
      );
    }

    _triggerQbScramble() {
      if (!this._canQbScramble()) return;
      this._startRunPlay({ isScramble: true });
    }

    _triggerRpoHandoff() {
      if (
        this.state.paused ||
        this.state.phase !== 'PLAYING' ||
        !this.state.rb ||
        !this.state.rb.rpoOpen ||
        this.state.throwCharge
      ) {
        return;
      }
      this._startRunPlay({ isScramble: false });
    }

    _startRunPlay({ isScramble = false } = {}) {
      if (this.state.rb) {
        this.state.rb.rpoOpen = false;
      }
      this.state.phase = 'RPO_RUN';
      this.state.throwCharge = null;
      this.state.targetPoint = null;

      const centerX = clamp(this.qb.x, 12, FIELD.WIDTH - 12);
      const laneDefs = [
        { id: 'left', label: 'LEFT', keyHint: '1', x: clamp(centerX - 10.5, 5.5, FIELD.WIDTH - 5.5), y: 3.0 },
        { id: 'mid', label: 'MIDDLE', keyHint: '2', x: centerX, y: 3.0 },
        { id: 'right', label: 'RIGHT', keyHint: '3', x: clamp(centerX + 10.5, 5.5, FIELD.WIDTH - 5.5), y: 3.0 },
      ];

      // Evaluate real defensive box congestion per lane from live defender positions
      const isTwoPt = Boolean(
        this.state.mode === 'full' && this.state.full && this.state.full.isTwoPtAttempt
      );
      const downRunKey = isScramble ? 0 : this._getDownRunKeyLevel(this.state.down);
      const lanes = laneDefs.map((ld) => {
        let load = 0;
        for (const def of this.state.defenders) {
          if (def.y > 18) continue;
          const dx = Math.abs(def.x - ld.x);
          if (dx > 10.5) continue;
          const proxX = 1 - dx / 10.5;
          const proxY = def.y <= 9.5 ? 1.0 : Math.max(0.25, 1 - (def.y - 9.5) / 10.0);
          let roleWeight = 0.85;
          if (def.behavior === 'blitz') roleWeight = isScramble ? 1.7 : 1.45;
          else if (def.role === 'lb') roleWeight = 1.3;
          else if (def.role === 'safety') {
            roleWeight = def.safetyMode === 'run_box' ? 1.4 : 0.45;
          }
          load += proxX * proxY * roleWeight;
        }
        if (this.state.isBlitz && ld.id === 'mid') load += 0.45;
        if (downRunKey > 0 && this.state.difficulty !== 'no_defense') {
          load += downRunKey * 0.85;
        }
        if (isTwoPt && this.state.difficulty !== 'no_defense') {
          load = Math.max(load + 1.65, 2.65);
        }
        load = Math.max(0, load + (Math.random() - 0.5) * 0.25);
        return { ...ld, load };
      });

      const oOffsets = [-4.4, -2.2, 0, 2.2, 4.4];
      const oLine = oOffsets.map((ox) => ({
        x: clamp(centerX + ox, 4, FIELD.WIDTH - 4),
        y: -0.65,
        radius: 0.82,
      }));
      const dOffsets = isTwoPt ? [-5.2, -3.1, -1.0, 1.0, 3.1, 5.2] : [-3.6, -1.2, 1.2, 3.6];
      const dLine =
        this.state.difficulty === 'no_defense'
          ? []
          : dOffsets.map((dx) => ({
              x: clamp(centerX + dx, 4, FIELD.WIDTH - 4),
              y: 0.8,
              radius: 0.82,
            }));

      const carrierStartX = isScramble ? this.qb.x : this.state.rb.x;
      const carrierStartY = isScramble ? this.qb.y : this.state.rb.y;
      const rb = {
        x: carrierStartX,
        y: carrierStartY,
        vx: 0,
        vy: 0,
        radius: isScramble ? this.qb.radius : RPO.RB_RADIUS,
        trail: [{ x: carrierStartX, y: carrierStartY }],
      };

      this.state.run = {
        isScramble,
        isTwoPt,
        isExperimental: true,
        downRunKey,
        stage: 'GAP_SELECT', // 'GAP_SELECT' | 'TIMING' | 'JUKE_TIMING' | 'RUN_OUT'
        rb,
        lanes,
        selectedLane: null,
        gapTimer: RPO.GAP_DECISION_SEC,
        meterPos: 0.02,
        meterDir: 1,
        meterSpeed: RPO.METER_BASE_SPEED,
        meterCycles: 0,
        sweetSpot: 0.5,
        greenHalf: 0.08,
        yellowHalf: 0.20,
        boxLabel: 'BALANCED BOX',
        timingTier: null, // 'GREEN' | 'YELLOW' | 'RED'
        initialTier: null,
        jukeAttempt: 0,
        jukeMax: RPO.JUKE_MAX_ATTEMPTS,
        jukeSuccesses: 0,
        jukeHistory: [],
        lastJukeSweetSpot: null,
        jukeBarAngle: 0,
        lastJukeBarAngle: null,
        fumbleZone: null,
        pendingJuke: false,
        jukeDir: Math.random() < 0.5 ? -1 : 1,
        outcome: null,
        path: [],
        pathDist: 0,
        pathTotal: 0,
        breakFx: null,
        elapsed: 0,
        oLine,
        dLine,
      };

      this.audio.playSnap(false);
      this._updateHUD();
    }

    _selectRunGap(laneId, timedOut = false) {
      const run = this.state.run;
      if (!run || run.stage !== 'GAP_SELECT') return;

      const lane = run.lanes.find((l) => l.id === laneId) || run.lanes[1];
      run.selectedLane = lane;
      run.stage = 'TIMING';

      const diffId = this.state.difficulty;
      const diffWidth =
        diffId === 'no_defense' ? 1.45 : diffId === 'easy' ? 1.04 : diffId === 'hard' ? 0.72 : 0.88;
      const diffSpeed =
        diffId === 'no_defense' ? 0.75 : diffId === 'easy' ? 0.90 : diffId === 'hard' ? 1.24 : 1.06;

      // Box density controls how forgiving the break-tackle timing window is
      const isFourMinRun = !run.isScramble && !run.isTwoPt && this._isFourMinuteRunMode();
      const effectiveLoad = Math.max(
        run.isTwoPt && diffId !== 'no_defense' ? 2.6 : 0,
        (lane.load + (timedOut ? 0.65 : 0)) * (isFourMinRun ? 0.8 : 1.0)
      );
      const isLight = effectiveLoad < 1.05;
      const isStacked = effectiveLoad >= 2.25;
      run.boxLabel = run.isTwoPt
        ? 'GOAL LINE STACKED!'
        : run.downRunKey >= 0.55 && isStacked
        ? 'RUN KEYED! STACKED BOX!'
        : isLight
        ? 'OPEN LANE!'
        : isStacked
        ? 'STACKED BOX!'
        : run.downRunKey >= 0.55
        ? 'DEFENSE KEYING RUN!'
        : 'BALANCED BOX';

      const loadWidthMult = (isLight ? 1.04 : isStacked ? 0.52 : 0.84) * (isFourMinRun ? 1.18 : 1.0);
      run.sweetSpot = 0.42 + Math.random() * 0.16;
      run.greenHalf = clamp(0.048 * diffWidth * loadWidthMult, 0.022, 0.085);
      run.yellowHalf = clamp(0.145 * diffWidth * loadWidthMult, 0.075, 0.22);
      run.meterSpeed = RPO.METER_BASE_SPEED * diffSpeed * (0.94 + Math.min(2.6, effectiveLoad) * 0.14);
      run.meterPos = 0.02;
      run.meterDir = 1;
      run.meterCycles = 0;
      run.timingReadyAt = performance.now() + 120;

      this.audio.playTick(false);
      this._updateHUD();
    }

    _lockRunTiming(autoMiss = false) {
      const run = this.state.run;
      if (!run || run.stage !== 'TIMING') return;

      const lane = run.selectedLane || run.lanes[1];
      const dist = Math.abs(run.meterPos - run.sweetSpot);
      const tier = autoMiss
        ? 'RED'
        : dist <= run.greenHalf
        ? 'GREEN'
        : dist <= run.yellowHalf
        ? 'YELLOW'
        : 'RED';
      run.timingTier = tier;

      const diffId = this.state.difficulty;
      const isScramble = Boolean(run.isScramble);
      const isLight = lane.load < 1.05;
      const isStacked = lane.load >= 2.25;
      const randRange = (a, b) => a + Math.random() * (b - a);

      // Big-run (explosive breakaway) likelihood scales down with difficulty (QBs have lower ceiling than RBs)
      const bigRunProbOpen = isScramble
        ? diffId === 'easy' ? 0.10 : diffId === 'medium' ? 0.06 : diffId === 'hard' ? 0.03 : 0.45
        : diffId === 'easy' ? 0.16 : diffId === 'medium' ? 0.10 : diffId === 'hard' ? 0.05 : 0.70;
      const bigRunProbBal = isScramble
        ? diffId === 'easy' ? 0.05 : diffId === 'medium' ? 0.03 : diffId === 'hard' ? 0.015 : 0.30
        : diffId === 'easy' ? 0.08 : diffId === 'medium' ? 0.05 : diffId === 'hard' ? 0.025 : 0.50;
      // Rare "TO THE HOUSE!" huge breakaway TD on Open Lane + GREEN
      const hugeRunProbOpen = isScramble
        ? diffId === 'easy' ? 0.02 : diffId === 'medium' ? 0.01 : diffId === 'hard' ? 0.005 : 0.05
        : diffId === 'easy' ? 0.05 : diffId === 'medium' ? 0.035 : diffId === 'hard' ? 0.02 : 0.10;

      const isDriveMode = this.state.mode === 'full' || this.state.mode === 'drill';
      const goalLineY = isDriveMode
        ? GAME.DRILL_GOAL_LINE_YARD - this.state.yardLine
        : FIELD.PLAYABLE_DEPTH;

      // Experimental Running Mode:
      // Initial basic meter requires GREEN to burst past 2 yards and trigger up to 5 shifting juke meters.
      // Both YELLOW and RED end the run without entering the juke phase.
      if (run.isExperimental) {
        run.initialTier = tier;
        const minX = FIELD.SIDELINE_INBOUND_PAD;
        const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
        const rb = run.rb;
        const sRunMod = this.state.seasonContext ? this.state.seasonContext.userOffMod : null;

        if (tier !== 'GREEN') {
          let rawYards;
          if (tier === 'YELLOW') {
            if (diffId === 'no_defense') rawYards = randRange(3, 6);
            else if (isLight) {
              rawYards =
                diffId === 'easy'
                  ? randRange(2.5, 4.5)
                  : diffId === 'medium'
                  ? randRange(2, 4)
                  : randRange(1.5, 3.5);
            } else if (isStacked) {
              rawYards = randRange(-0.5, 1.8);
            } else {
              rawYards =
                diffId === 'easy'
                  ? randRange(1.5, 3.5)
                  : diffId === 'medium'
                  ? randRange(1, 3)
                  : randRange(0.5, 2.5);
            }
            if (isScramble && diffId !== 'no_defense') {
              rawYards = rawYards > 0 ? rawYards * 0.86 : rawYards - 0.5;
            }
            if (!isScramble && this._isFourMinuteRunMode()) {
              rawYards += randRange(1.0, 2.0);
            }
            if (sRunMod && rawYards > 0) {
              rawYards *= isScramble ? sRunMod.qbScrambleSpeedMult : sRunMod.rbYardsMult;
            }
          } else {
            if (diffId === 'no_defense') rawYards = randRange(0.5, 1.4);
            else if (isLight) rawYards = randRange(0, 1.4);
            else if (isStacked || this.state.isBlitz) rawYards = randRange(-3.5, 0);
            else rawYards = randRange(-2, 0.5);
            if (isScramble && diffId !== 'no_defense') rawYards -= 0.5;
          }

          let yardsGained = tier === 'RED' ? Math.min(1, Math.round(rawYards)) : Math.round(rawYards);
          if (run.isTwoPt && diffId !== 'no_defense') {
            yardsGained = Math.min(1, yardsGained);
          }
          let isTouchdown = false;
          if (yardsGained >= goalLineY) {
            yardsGained = Math.ceil(goalLineY);
            isTouchdown = true;
          }
          const endY = isTouchdown ? goalLineY + 1.2 : Math.max(-4.0, yardsGained);
          const endX = clamp(
            tier === 'YELLOW' ? lane.x + (Math.random() - 0.5) * 2.0 : (rb.x + lane.x) * 0.5,
            minX + 1.5,
            maxX - 1.5
          );
          const outOfBounds =
            !isTouchdown &&
            (endX <= GAME.SIDELINE_CLOCK_STOP_YDS || endX >= FIELD.WIDTH - GAME.SIDELINE_CLOCK_STOP_YDS);
          const midY = Math.max(rb.y + 1.0, Math.min(1.8, endY));
          const pts =
            endY <= 1.0
              ? [{ x: rb.x, y: rb.y }, { x: endX, y: endY }]
              : [
                  { x: rb.x, y: rb.y },
                  { x: lane.x, y: midY },
                  { x: endX, y: endY },
                ];
          let totalLen = 0;
          for (let i = 0; i < pts.length - 1; i++) {
            totalLen += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
          }

          const canFumble =
            tier === 'RED' &&
            (isStacked || (isScramble && this.state.isBlitz)) &&
            (this.state.difficulty === 'medium' || this.state.difficulty === 'hard') &&
            !isTouchdown;
          const baseFumbleProb = isScramble ? 0.12 : RPO.FUMBLE_RED_CHANCE;
          const fumbleMult = sRunMod
            ? isScramble
              ? sRunMod.qbFumbleMult
              : sRunMod.rbFumbleMult
            : 1;
          const fumble = canFumble && Math.random() < baseFumbleProb * fumbleMult;

          run.path = pts;
          run.pathDist = 0;
          run.pathTotal = Math.max(1.0, totalLen);
          run.pendingJuke = false;
          run.outcome = {
            yardsGained,
            isTouchdown,
            isHugeBreakaway: false,
            outOfBounds,
            fumble,
            tier,
            boxLabel: run.boxLabel,
            jukeSuccesses: 0,
            isExperimentalBigRun: false,
          };
          run.stage = 'RUN_OUT';
          if (tier === 'RED') {
            this.audio.playNegative(false);
          } else {
            this.audio.playTick(false);
          }
          this._updateHUD();
          return;
        }

        // GREEN on initial meter: burst forward to 2 yards (or to the 1-yd line on a 2-pt conversion for a goal-line juke)
        const triggerY = run.isTwoPt ? Math.min(1.0, goalLineY * 0.5) : RPO.JUKE_TRIGGER_YDS;
        if (!run.isTwoPt && goalLineY <= triggerY) {
          const endY = goalLineY + 1.2;
          const endX = clamp(lane.x, minX + 1.5, maxX - 1.5);
          const midY = Math.max(rb.y + 1.0, Math.min(1.0, endY));
          const pts = [
            { x: rb.x, y: rb.y },
            { x: lane.x, y: midY },
            { x: endX, y: endY },
          ];
          let totalLen = 0;
          for (let i = 0; i < pts.length - 1; i++) {
            totalLen += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
          }
          run.path = pts;
          run.pathDist = 0;
          run.pathTotal = Math.max(1.0, totalLen);
          run.pendingJuke = false;
          run.outcome = {
            yardsGained: Math.ceil(goalLineY),
            isTouchdown: true,
            isHugeBreakaway: false,
            outOfBounds: false,
            fumble: false,
            tier,
            boxLabel: run.boxLabel,
            jukeSuccesses: 0,
            isExperimentalBigRun: false,
          };
          run.stage = 'RUN_OUT';
          if (tier === 'GREEN') {
            run.breakFx = { timer: 0.65, duration: 0.65, label: 'BROKEN TACKLE!' };
            this.audio.playPumpFake();
          } else {
            this.audio.playTick(false);
          }
          this._updateHUD();
          return;
        }

        const midY = Math.max(rb.y + 1.2, 0.2);
        const endX = clamp(lane.x + (Math.random() - 0.5) * 1.2, minX + 2.0, maxX - 2.0);
        const pts = [
          { x: rb.x, y: rb.y },
          { x: lane.x, y: midY },
          { x: endX, y: triggerY },
        ];
        let totalLen = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          totalLen += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        }
        run.path = pts;
        run.pathDist = 0;
        run.pathTotal = Math.max(1.0, totalLen);
        run.pendingJuke = true;
        run.outcome = null;
        run.stage = 'RUN_OUT';

        if (tier === 'GREEN') {
          run.breakFx = { timer: 0.55, duration: 0.55, label: 'THROUGH THE HOLE!' };
          this.audio.playPumpFake();
          this._triggerFx({ shake: 2.5, flashColor: 'rgba(34, 197, 94, 0.14)' });
        } else {
          this.audio.playTick(false);
        }
        this._updateHUD();
        return;
      }

      let rawYards;
      let isHugeBreakaway = false;
      if (tier === 'GREEN') {
        if (diffId === 'no_defense') {
          rawYards = randRange(18, 35);
        } else if (isLight) {
          if (Math.random() < hugeRunProbOpen) {
            isHugeBreakaway = true;
            rawYards = goalLineY + 1;
          } else if (Math.random() < bigRunProbOpen) {
            rawYards =
              diffId === 'easy'
                ? randRange(10, 17)
                : diffId === 'medium'
                ? randRange(9, 15)
                : randRange(8, 13);
          } else {
            rawYards =
              diffId === 'easy'
                ? randRange(5, 8.5)
                : diffId === 'medium'
                ? randRange(4.5, 7.5)
                : randRange(4, 6.5);
          }
        } else if (isStacked) {
          rawYards =
            diffId === 'easy'
              ? randRange(2, 4.5)
              : diffId === 'medium'
              ? randRange(1.5, 4)
              : randRange(1, 3);
        } else {
          const isBig = Math.random() < bigRunProbBal;
          if (isBig) {
            rawYards =
              diffId === 'easy'
                ? randRange(9, 14)
                : diffId === 'medium'
                ? randRange(8, 12)
                : randRange(7, 10);
          } else {
            rawYards =
              diffId === 'easy'
                ? randRange(4, 6.5)
                : diffId === 'medium'
                ? randRange(3.5, 5.5)
                : randRange(3, 5);
          }
        }
      } else if (tier === 'YELLOW') {
        if (diffId === 'no_defense') rawYards = randRange(9, 16);
        else if (isLight) {
          rawYards =
            diffId === 'easy'
              ? randRange(3, 5.5)
              : diffId === 'medium'
              ? randRange(2.5, 5)
              : randRange(2, 4.5);
        } else if (isStacked) {
          rawYards = randRange(-0.5, 2);
        } else {
          rawYards =
            diffId === 'easy'
              ? randRange(1.5, 4)
              : diffId === 'medium'
              ? randRange(1, 3.5)
              : randRange(0.5, 3);
        }
      } else {
        if (diffId === 'no_defense') rawYards = randRange(3, 6);
        else if (isLight) rawYards = randRange(0, 2);
        else if (isStacked || this.state.isBlitz) rawYards = randRange(-3.5, 0);
        else rawYards = randRange(-2, 0.5);
      }

      if (isScramble && !isHugeBreakaway && diffId !== 'no_defense') {
        rawYards = rawYards > 0 ? rawYards * 0.86 : rawYards - 0.5;
      }

      // Winning in Q4 under 2:00: heavy run-blocking personnel gears plays toward successful runs
      if (!isScramble && !isHugeBreakaway && this._isFourMinuteRunMode()) {
        if (tier === 'GREEN') rawYards += randRange(1.5, 2.8);
        else if (tier === 'YELLOW') rawYards += randRange(1.2, 2.2);
        else rawYards += 1.0;
      }

      const sRunMod = this.state.seasonContext ? this.state.seasonContext.userOffMod : null;
      if (sRunMod) {
        if (isScramble) {
          if (rawYards > 0) rawYards *= sRunMod.qbScrambleSpeedMult;
        } else {
          if (rawYards > 0) rawYards *= sRunMod.rbYardsMult;
        }
      }

      let yardsGained = Math.round(rawYards);
      if (run.isTwoPt && diffId !== 'no_defense') {
        if (tier === 'GREEN') {
          const twoPtRoll =
            diffId === 'easy'
              ? randRange(1.2, 2.35)
              : diffId === 'medium'
              ? randRange(1.0, 2.15)
              : randRange(0.85, 2.05);
          yardsGained = Math.round(twoPtRoll);
        } else {
          yardsGained = Math.min(1, yardsGained);
        }
      }
      let isTouchdown = false;
      if (yardsGained >= goalLineY) {
        yardsGained = Math.ceil(goalLineY);
        isTouchdown = true;
      }

      // Compute visual run-out path through the chosen gap
      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
      let endX = lane.x + (Math.random() - 0.5) * 3.2;
      if (lane.id === 'left' && yardsGained >= 6) {
        endX = clamp(lane.x - Math.min(9.5, yardsGained * 0.45), minX, maxX);
      } else if (lane.id === 'right' && yardsGained >= 6) {
        endX = clamp(lane.x + Math.min(9.5, yardsGained * 0.45), minX, maxX);
      } else {
        endX = clamp(endX, minX + 1.5, maxX - 1.5);
      }

      const endY = isTouchdown ? goalLineY + 1.2 : Math.max(-4.0, yardsGained);
      const outOfBounds =
        !isTouchdown &&
        (endX <= GAME.SIDELINE_CLOCK_STOP_YDS || endX >= FIELD.WIDTH - GAME.SIDELINE_CLOCK_STOP_YDS);

      const canFumble =
        tier === 'RED' &&
        (isStacked || (isScramble && this.state.isBlitz)) &&
        (this.state.difficulty === 'medium' || this.state.difficulty === 'hard') &&
        !isTouchdown;
      const baseFumbleProb = isScramble ? 0.12 : RPO.FUMBLE_RED_CHANCE;
      const fumbleMult = sRunMod
        ? isScramble
          ? sRunMod.qbFumbleMult
          : sRunMod.rbFumbleMult
        : 1;
      const fumbleProb = baseFumbleProb * fumbleMult;
      const fumble = canFumble && Math.random() < fumbleProb;

      const rb = run.rb;
      const midY = Math.max(rb.y + 1.5, Math.min(2.2, endY));
      const pts =
        endY <= 1.0
          ? [{ x: rb.x, y: rb.y }, { x: clamp((rb.x + lane.x) * 0.5, minX, maxX), y: endY }]
          : [
              { x: rb.x, y: rb.y },
              { x: lane.x, y: midY },
              { x: endX, y: endY },
            ];

      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        totalLen += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      }

      run.path = pts;
      run.pathDist = 0;
      run.pathTotal = Math.max(1.0, totalLen);
      run.outcome = {
        yardsGained,
        isTouchdown,
        isHugeBreakaway,
        outOfBounds,
        fumble,
        tier,
        boxLabel: run.boxLabel,
      };
      run.stage = 'RUN_OUT';

      if (isHugeBreakaway) {
        run.breakFx = { timer: 0.9, duration: 0.9, label: 'TO THE HOUSE!!' };
        this.audio.playPumpFake();
        this._triggerFx({ shake: 5, flashColor: 'rgba(34, 197, 94, 0.28)' });
      } else if (tier === 'GREEN') {
        run.breakFx = { timer: 0.65, duration: 0.65, label: 'BROKEN TACKLE!' };
        this.audio.playPumpFake();
        this._triggerFx({ shake: 3, flashColor: 'rgba(34, 197, 94, 0.16)' });
      } else if (tier === 'RED') {
        this.audio.playNegative(false);
      } else {
        this.audio.playTick(false);
      }

      this._updateHUD();
    }

    _startJukeMeter() {
      const run = this.state.run;
      if (!run) return;

      run.pendingJuke = false;
      run.jukeAttempt += 1;
      run.stage = 'JUKE_TIMING';

      const diffId = this.state.difficulty;
      const diffWidth =
        diffId === 'no_defense' ? 1.42 : diffId === 'easy' ? 1.06 : diffId === 'hard' ? 0.74 : 0.90;
      const diffSpeed =
        diffId === 'no_defense' ? 0.78 : diffId === 'easy' ? 0.92 : diffId === 'hard' ? 1.24 : 1.08;

      const step = run.jukeAttempt - 1; // 0..4
      const attemptGreenMult = Math.max(0.42, 1.0 - step * 0.14);
      const attemptYellowMult = Math.max(0.62, 1.0 - step * 0.09);
      const attemptSpeedMult = 1.0 + step * 0.10;
      const initBonus = run.jukeAttempt === 1 && run.initialTier === 'GREEN' ? 1.15 : 1.0;
      const isFourMinRun = !run.isScramble && this._isFourMinuteRunMode();
      const fourMinMult = isFourMinRun ? 1.12 : 1.0;
      const keyLevel = Math.max(run.downRunKey || 0, run.isTwoPt ? 0.75 : 0);
      const keyWidthMult = 1.0 - keyLevel * 0.14;
      const keySpeedMult = 1.0 + keyLevel * 0.08;

      // Move the green zone to a new spot on the bar every juke attempt
      let nextSpot = 0.16 + Math.random() * 0.68;
      if (run.lastJukeSweetSpot !== null) {
        let tries = 0;
        while (Math.abs(nextSpot - run.lastJukeSweetSpot) < 0.20 && tries < 14) {
          nextSpot = 0.16 + Math.random() * 0.68;
          tries += 1;
        }
        if (Math.abs(nextSpot - run.lastJukeSweetSpot) < 0.16) {
          nextSpot = clamp(1.0 - run.lastJukeSweetSpot, 0.16, 0.84);
        }
      }
      run.sweetSpot = nextSpot;
      run.lastJukeSweetSpot = nextSpot;
      run.greenHalf = clamp(0.068 * diffWidth * attemptGreenMult * initBonus * fourMinMult * keyWidthMult, 0.020, 0.11);
      run.yellowHalf = clamp(0.145 * diffWidth * attemptYellowMult * fourMinMult * keyWidthMult, 0.060, 0.22);
      run.meterSpeed = RPO.JUKE_METER_BASE_SPEED * diffSpeed * attemptSpeedMult * keySpeedMult;

      // Place a 15% forced-fumble danger zone anywhere on the bar (can split yellow/green,
      // while always leaving at least a hittable sliver of green uncovered)
      const fWidth = RPO.JUKE_FUMBLE_ZONE_WIDTH || 0.15;
      const gLeft = Math.max(0, run.sweetSpot - run.greenHalf);
      const gRight = Math.min(1, run.sweetSpot + run.greenHalf);
      const minGreenLeft = Math.min(0.022, (gRight - gLeft) * 0.45);
      let fStart = Math.random() * (1 - fWidth);
      for (let tries = 0; tries < 20; tries++) {
        const fEnd = fStart + fWidth;
        const overlap = Math.max(0, Math.min(gRight, fEnd) - Math.max(gLeft, fStart));
        if ((gRight - gLeft) - overlap >= minGreenLeft) break;
        fStart = Math.random() * (1 - fWidth);
      }
      run.fumbleZone = { start: fStart, end: fStart + fWidth };

      // Pick a fun random bar angle (-90° to +90°), noticeably different from the previous juke
      let nextAngle = (Math.random() - 0.5) * Math.PI;
      if (run.lastJukeBarAngle !== null) {
        let tries = 0;
        while (Math.abs(nextAngle - run.lastJukeBarAngle) < 0.48 && tries < 14) {
          nextAngle = (Math.random() - 0.5) * Math.PI;
          tries += 1;
        }
      }
      run.jukeBarAngle = nextAngle;
      run.lastJukeBarAngle = nextAngle;

      // Randomly start the cursor from either end of the bar
      const startFromEnd = Math.random() < 0.5;
      run.meterPos = startFromEnd ? 0.98 : 0.02;
      run.meterDir = startFromEnd ? -1 : 1;
      run.meterCycles = 0;
      run.timingReadyAt = performance.now() + 200;

      this.audio.playTick(false);
      this._updateHUD();
    }

    _lockJukeTiming(autoMiss = false) {
      const run = this.state.run;
      if (!run || run.stage !== 'JUKE_TIMING') return;

      const lockoutMs = RPO.JUKE_DISMISS_LOCKOUT_MS || 650;
      const inFumbleZone = Boolean(
        !autoMiss &&
          run.fumbleZone &&
          run.meterPos >= run.fumbleZone.start &&
          run.meterPos <= run.fumbleZone.end
      );
      const dist = Math.abs(run.meterPos - run.sweetSpot);
      const tier =
        autoMiss || inFumbleZone
          ? 'RED'
          : dist <= run.greenHalf
          ? 'GREEN'
          : dist <= run.yellowHalf
          ? 'YELLOW'
          : 'RED';

      run.timingTier = tier;
      run.jukeHistory.push(tier);

      const diffId = this.state.difficulty;
      const isScramble = Boolean(run.isScramble);
      const randRange = (a, b) => a + Math.random() * (b - a);
      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
      const rb = run.rb;
      const currentY = Math.max(0, rb.y);

      const isDriveMode = this.state.mode === 'full' || this.state.mode === 'drill';
      const goalLineY = isDriveMode
        ? GAME.DRILL_GOAL_LINE_YARD - this.state.yardLine
        : FIELD.PLAYABLE_DEPTH;

      const sRunMod = this.state.seasonContext ? this.state.seasonContext.userOffMod : null;
      const isFourMinRun = !isScramble && this._isFourMinuteRunMode();

      const scaleGain = (yds) => {
        let g = yds;
        if (isScramble && diffId !== 'no_defense') g *= 0.90;
        if (isFourMinRun) g += 0.45;
        if (sRunMod) {
          g *= isScramble ? sRunMod.qbScrambleSpeedMult : sRunMod.rbYardsMult;
        }
        return g;
      };

      if (tier === 'GREEN') {
        run.jukeSuccesses += 1;

        // Jukes 1..4: cut laterally, gain a chunk of yards, then pop the next juke meter
        if (run.jukeAttempt < run.jukeMax) {
          const segYards = scaleGain(
            diffId === 'no_defense'
              ? randRange(3.2, 4.8)
              : diffId === 'easy'
              ? randRange(2.4, 3.8)
              : diffId === 'medium'
              ? randRange(2.2, 3.4)
              : randRange(2.0, 3.1)
          );
          const nextY = currentY + segYards;

          // Pick a crisp lateral juke cut that stays comfortably in-bounds
          run.jukeDir = -run.jukeDir;
          if (rb.x < minX + 6.5) run.jukeDir = 1;
          else if (rb.x > maxX - 6.5) run.jukeDir = -1;
          const shiftX = run.jukeDir * randRange(2.2, 3.8);
          const nextX = clamp(rb.x + shiftX, minX + 2.2, maxX - 2.2);

          if (nextY >= goalLineY) {
            const endY = goalLineY + 1.2;
            const pts = [
              { x: rb.x, y: rb.y },
              { x: clamp(rb.x + shiftX * 0.6, minX + 1.5, maxX - 1.5), y: currentY + (endY - currentY) * 0.45 },
              { x: nextX, y: endY },
            ];
            let totalLen = 0;
            for (let i = 0; i < pts.length - 1; i++) {
              totalLen += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
            }
            run.path = pts;
            run.pathDist = 0;
            run.pathTotal = Math.max(1.0, totalLen);
            run.pendingJuke = false;
            this.state.jukeDismissLockoutUntil = performance.now() + lockoutMs;
            run.outcome = {
              yardsGained: Math.ceil(goalLineY),
              isTouchdown: true,
              isHugeBreakaway: false,
              outOfBounds: false,
              fumble: false,
              tier: 'GREEN',
              boxLabel: run.boxLabel,
              jukeSuccesses: run.jukeSuccesses,
              isExperimentalBigRun: false,
            };
            run.stage = 'RUN_OUT';
            run.breakFx = { timer: 0.7, duration: 0.7, label: `JUKE ${run.jukeSuccesses}/5 — TD!` };
            this.audio.playPumpFake();
            this._triggerFx({ shake: 3.5, flashColor: 'rgba(34, 197, 94, 0.22)' });
            this._updateHUD();
            return;
          }

          const midX = clamp(rb.x + shiftX * 0.75, minX + 1.8, maxX - 1.8);
          const pts = [
            { x: rb.x, y: rb.y },
            { x: midX, y: currentY + segYards * 0.45 },
            { x: nextX, y: nextY },
          ];
          let totalLen = 0;
          for (let i = 0; i < pts.length - 1; i++) {
            totalLen += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
          }
          run.path = pts;
          run.pathDist = 0;
          run.pathTotal = Math.max(1.0, totalLen);
          run.pendingJuke = true;
          run.outcome = null;
          run.stage = 'RUN_OUT';
          run.breakFx = { timer: 0.55, duration: 0.55, label: `JUKE ${run.jukeSuccesses}/${run.jukeMax}!` };
          this.audio.playPumpFake();
          this._triggerFx({ shake: 2.5, flashColor: 'rgba(34, 197, 94, 0.16)' });
          this._updateHUD();
          return;
        }

        // 5th GREEN! Small chance for an explosive big run!
        const bigRunProb = isScramble
          ? diffId === 'no_defense' ? 0.35 : diffId === 'easy' ? 0.18 : diffId === 'medium' ? 0.14 : 0.10
          : diffId === 'no_defense' ? 0.45 : diffId === 'easy' ? 0.25 : diffId === 'medium' ? 0.20 : 0.15;
        const isBigRun = Math.random() < bigRunProb;

        let extraYards;
        let isHugeBreakaway = false;
        if (isBigRun) {
          const toTheHouse = Math.random() < 0.28;
          extraYards = toTheHouse ? goalLineY - currentY + 1 : scaleGain(randRange(18, 36));
          isHugeBreakaway = true;
        } else {
          extraYards = scaleGain(randRange(3.2, 5.5));
        }

        let yardsGained = Math.round(currentY + extraYards);
        let isTouchdown = false;
        if (yardsGained >= goalLineY) {
          yardsGained = Math.ceil(goalLineY);
          isTouchdown = true;
        }

        run.jukeDir = -run.jukeDir;
        if (rb.x < minX + 6.5) run.jukeDir = 1;
        else if (rb.x > maxX - 6.5) run.jukeDir = -1;
        const shiftX = run.jukeDir * (isBigRun ? randRange(3.5, 6.5) : randRange(2.2, 3.8));
        const endX = clamp(rb.x + shiftX, minX + 1.5, maxX - 1.5);
        const endY = isTouchdown ? goalLineY + 1.2 : yardsGained;
        const outOfBounds =
          !isTouchdown &&
          (endX <= GAME.SIDELINE_CLOCK_STOP_YDS || endX >= FIELD.WIDTH - GAME.SIDELINE_CLOCK_STOP_YDS);

        const midX = clamp(rb.x + shiftX * 0.65, minX + 1.5, maxX - 1.5);
        const pts = [
          { x: rb.x, y: rb.y },
          { x: midX, y: currentY + (endY - currentY) * 0.38 },
          { x: endX, y: endY },
        ];
        let totalLen = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          totalLen += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        }

        run.path = pts;
        run.pathDist = 0;
        run.pathTotal = Math.max(1.0, totalLen);
        run.pendingJuke = false;
        this.state.jukeDismissLockoutUntil = performance.now() + lockoutMs;
        run.outcome = {
          yardsGained,
          isTouchdown,
          isHugeBreakaway,
          outOfBounds,
          fumble: false,
          tier: 'GREEN',
          boxLabel: run.boxLabel,
          jukeSuccesses: run.jukeSuccesses,
          isExperimentalBigRun: isBigRun,
        };
        run.stage = 'RUN_OUT';

        if (isBigRun) {
          run.breakFx = {
            timer: 0.95,
            duration: 0.95,
            label: isTouchdown ? 'TO THE HOUSE!!' : 'BIG RUN!!',
          };
          this.audio.playPumpFake();
          this._triggerFx({ shake: 5, flashColor: 'rgba(34, 197, 94, 0.28)' });
        } else {
          run.breakFx = { timer: 0.7, duration: 0.7, label: '5/5 JUKES!' };
          this.audio.playPumpFake();
          this._triggerFx({ shake: 3, flashColor: 'rgba(34, 197, 94, 0.18)' });
        }
        this._updateHUD();
        return;
      }

      // YELLOW or RED on juke meter: chain ends and carrier is tackled
      const extraYards = tier === 'YELLOW' ? randRange(0.7, 1.6) : randRange(0.0, 0.35);
      let yardsGained = Math.max(Math.round(currentY), Math.round(currentY + extraYards));
      if (run.isTwoPt && diffId !== 'no_defense') {
        yardsGained = Math.min(1, yardsGained);
      }
      let isTouchdown = false;
      if (yardsGained >= goalLineY) {
        yardsGained = Math.ceil(goalLineY);
        isTouchdown = true;
      }
      const fumbleMult = sRunMod
        ? isScramble
          ? sRunMod.qbFumbleMult
          : sRunMod.rbFumbleMult
        : 1;
      const fumble =
        inFumbleZone &&
        !isTouchdown &&
        Math.random() < (RPO.JUKE_FUMBLE_ZONE_CHANCE || 0.10) * fumbleMult;

      const endX = clamp(rb.x + (Math.random() - 0.5) * 1.4, minX + 1.0, maxX - 1.0);
      const endY = isTouchdown ? goalLineY + 1.2 : Math.max(rb.y + 0.2, yardsGained);
      const outOfBounds =
        !isTouchdown &&
        (endX <= GAME.SIDELINE_CLOCK_STOP_YDS || endX >= FIELD.WIDTH - GAME.SIDELINE_CLOCK_STOP_YDS);

      const pts = [{ x: rb.x, y: rb.y }, { x: endX, y: endY }];
      const totalLen = Math.hypot(endX - rb.x, endY - rb.y);

      run.path = pts;
      run.pathDist = 0;
      run.pathTotal = Math.max(0.5, totalLen);
      run.pendingJuke = false;
      this.state.jukeDismissLockoutUntil = performance.now() + lockoutMs;
      run.outcome = {
        yardsGained,
        isTouchdown,
        isHugeBreakaway: false,
        outOfBounds,
        fumble,
        fumbleCause: fumble ? 'FORCED FUMBLE!' : null,
        tier,
        boxLabel: run.boxLabel,
        jukeSuccesses: run.jukeSuccesses,
        isExperimentalBigRun: false,
      };
      run.stage = 'RUN_OUT';

      if (fumble) {
        run.breakFx = { timer: 0.75, duration: 0.75, label: 'STRIPPED! FUMBLE!' };
        this.audio.playNegative(true);
        this._triggerFx({ shake: 5, flashColor: 'rgba(239, 68, 68, 0.30)' });
      } else if (inFumbleZone) {
        run.breakFx = { timer: 0.55, duration: 0.55, label: 'STRIP ATTEMPT!' };
        this.audio.playNegative(false);
        this._triggerFx({ shake: 2.5, flashColor: 'rgba(239, 68, 68, 0.18)' });
      } else if (tier === 'RED') {
        this.audio.playNegative(false);
      } else {
        this.audio.playTick(false);
      }
      this._updateHUD();
    }

    _updateRpoRun(dt) {
      const run = this.state.run;
      if (!run || !run.rb) return;

      run.elapsed += dt;
      if (run.breakFx) {
        run.breakFx.timer = Math.max(0, run.breakFx.timer - dt);
        if (run.breakFx.timer <= 0) run.breakFx = null;
      }

      if (run.stage === 'GAP_SELECT') {
        run.gapTimer = Math.max(0, run.gapTimer - dt);
        if (run.gapTimer <= 0) {
          this._selectRunGap('mid', true);
        }
        return;
      }

      if (run.stage === 'TIMING') {
        run.meterPos += run.meterDir * run.meterSpeed * dt;
        if (run.meterPos >= 1.0) {
          run.meterPos = 1.0;
          run.meterDir = -1;
          run.meterCycles += 1;
        } else if (run.meterPos <= 0.0) {
          run.meterPos = 0.0;
          run.meterDir = 1;
          run.meterCycles += 1;
          if (run.meterCycles >= 2) {
            this._lockRunTiming(true);
            return;
          }
        }
        // Subtle RB step toward the chosen gap while meter sweeps
        const lane = run.selectedLane || run.lanes[1];
        const rb = run.rb;
        const dx = lane.x - rb.x;
        const dy = Math.max(-2.5, -1.2) - rb.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.25) {
          const step = Math.min(d, 2.2 * dt);
          rb.x += (dx / d) * step;
          rb.y += (dy / d) * step;
          if (run.isScramble) {
            this.qb.x = rb.x;
            this.qb.y = rb.y;
          } else if (this.state.rb) {
            this.state.rb.x = rb.x;
            this.state.rb.y = rb.y;
          }
        }
        return;
      }

      if (run.stage === 'JUKE_TIMING') {
        run.meterPos += run.meterDir * run.meterSpeed * dt;
        if (run.meterPos >= 1.0) {
          run.meterPos = 1.0;
          run.meterDir = -1;
          run.meterCycles += 1;
          if (run.meterCycles >= 2) {
            this._lockJukeTiming(true);
            return;
          }
        } else if (run.meterPos <= 0.0) {
          run.meterPos = 0.0;
          run.meterDir = 1;
          run.meterCycles += 1;
          if (run.meterCycles >= 2) {
            this._lockJukeTiming(true);
            return;
          }
        }
        // Slow-motion pursuit during the juke window
        const playableTopY = this._getPlayableTopY();
        for (const def of this.state.defenders) {
          def.updateRunPursuit(dt * 0.14, run.rb, playableTopY);
        }
        return;
      }

      if (run.stage === 'RUN_OUT') {
        const rb = run.rb;
        const sprintSpeed =
          run.outcome && run.outcome.isHugeBreakaway
            ? Math.max(RPO.RB_RUN_SPEED * 1.65, run.pathTotal / 1.85)
            : run.timingTier === 'GREEN'
            ? RPO.RB_RUN_SPEED * 1.25
            : run.timingTier === 'RED'
            ? RPO.RB_RUN_SPEED * 0.78
            : RPO.RB_RUN_SPEED;
        run.pathDist = Math.min(run.pathTotal, run.pathDist + sprintSpeed * dt);

        // Sample position along run.path
        let acc = 0;
        let nextX = rb.x;
        let nextY = rb.y;
        for (let i = 0; i < run.path.length - 1; i++) {
          const a = run.path[i];
          const b = run.path[i + 1];
          const seg = Math.hypot(b.x - a.x, b.y - a.y);
          if (run.pathDist <= acc + seg || i === run.path.length - 2) {
            const t = seg > 1e-5 ? clamp((run.pathDist - acc) / seg, 0, 1) : 1;
            nextX = a.x + (b.x - a.x) * t;
            nextY = a.y + (b.y - a.y) * t;
            rb.vx = seg > 1e-5 ? ((b.x - a.x) / seg) * sprintSpeed : 0;
            rb.vy = seg > 1e-5 ? ((b.y - a.y) / seg) * sprintSpeed : sprintSpeed;
            break;
          }
          acc += seg;
        }
        rb.x = nextX;
        rb.y = nextY;

        const lastPt = rb.trail[rb.trail.length - 1];
        if (!lastPt || Math.hypot(rb.x - lastPt.x, rb.y - lastPt.y) >= 0.4) {
          rb.trail.push({ x: rb.x, y: rb.y });
        }
        if (run.isScramble) {
          this.qb.x = rb.x;
          this.qb.y = rb.y;
        } else if (this.state.rb) {
          this.state.rb.x = rb.x;
          this.state.rb.y = rb.y;
        }

        // Defenders visibly pursue during run-out
        const playableTopY = this._getPlayableTopY();
        const pursueDt = run.timingTier === 'GREEN' ? dt * 0.65 : dt;
        for (const def of this.state.defenders) {
          def.updateRunPursuit(pursueDt, rb, playableTopY);
        }
        for (const wr of this.state.receivers) {
          wr.update(dt * 0.5);
        }
        if (this.state.laserRobot) {
          this.state.laserRobot.update(dt);
        }

        if (run.pathDist >= run.pathTotal - 1e-4) {
          if (run.pendingJuke) {
            this._startJukeMeter();
          } else {
            this._resolveRpoRun(run.outcome);
          }
        }
      }
    }

    _resolveRpoRun(outcome) {
      const run = this.state.run;
      const rb = run.rb;
      if (run && run.isExperimental && run.jukeAttempt > 0) {
        const until = performance.now() + (RPO.JUKE_DISMISS_LOCKOUT_MS || 650);
        this.state.jukeDismissLockoutUntil = Math.max(this.state.jukeDismissLockoutUntil || 0, until);
      }
      const {
        yardsGained,
        isTouchdown,
        isHugeBreakaway,
        outOfBounds,
        fumble,
        fumbleCause = null,
        tier,
        boxLabel,
        jukeSuccesses = 0,
        isExperimentalBigRun = false,
      } = outcome;
      const impactPoint = { x: rb.x, y: rb.y };

      if (fumble) {
        this._resolveTurn({
          type: 'FUMBLE',
          label: 'FUMBLE! LOST!',
          isScramble: Boolean(run.isScramble),
          points: SCORING.INTERCEPTION_PENALTY,
          impactPoint,
          breakdown: { yards: yardsGained },
          callouts: [fumbleCause || 'STACKED BOX HIT!'],
        });
        return;
      }

      const callouts = [];
      if (isExperimentalBigRun) {
        callouts.push(isTouchdown ? 'TO THE HOUSE!!' : '5/5 JUKES — BIG RUN!!');
      } else if (isHugeBreakaway) {
        callouts.push('TO THE HOUSE!!');
      } else if (jukeSuccesses > 0) {
        callouts.push(
          jukeSuccesses >= RPO.JUKE_MAX_ATTEMPTS
            ? '5/5 JUKES!'
            : `${jukeSuccesses} JUKE${jukeSuccesses === 1 ? '' : 'S'}!`
        );
      } else if (tier === 'GREEN') {
        callouts.push('BROKEN TACKLE!');
      } else if (boxLabel === 'OPEN LANE!' && yardsGained >= 5) {
        callouts.push('GREAT READ!');
      }
      if (outOfBounds) {
        callouts.push('OUT OF BOUNDS');
      } else if (yardsGained < 0) {
        callouts.push('TACKLE FOR LOSS');
      }

      const breakBonus =
        (tier === 'GREEN' || run.initialTier === 'GREEN' ? RPO.BREAK_TACKLE_BONUS : 0) +
        jukeSuccesses * (RPO.JUKE_BONUS_POINTS || 0);
      const tdBonus =
        isTouchdown && this.state.mode === 'drill' ? SCORING.TOUCHDOWN_BONUS : 0;
      const basePts = Math.max(0, yardsGained) * RPO.POINTS_PER_YARD;
      const totalPts = Math.round(basePts + breakBonus + tdBonus);

      const isScramble = Boolean(run.isScramble);
      const label = isTouchdown
        ? isScramble
          ? 'QB SCRAMBLE TD!!'
          : 'RUSHING TOUCHDOWN!'
        : yardsGained > 0
        ? isScramble
          ? `QB SCRAMBLE +${yardsGained} YD${yardsGained === 1 ? '' : 'S'}`
          : `RUN FOR +${yardsGained} YD${yardsGained === 1 ? '' : 'S'}`
        : yardsGained === 0
        ? 'NO GAIN'
        : isScramble
        ? `SCRAMBLE STUFFED (${yardsGained} YDS)`
        : `STUFFED (${yardsGained} YDS)`;

      this._resolveTurn({
        type: 'RUN',
        label,
        isScramble,
        isTouchdown,
        outOfBounds,
        points: totalPts,
        impactPoint,
        breakdown: {
          yards: yardsGained,
          distancePts: basePts,
          accuracyPts: breakBonus,
          yacYards: 0,
          touchdownBonus: tdBonus,
        },
        callouts: callouts.slice(0, 2),
      });
    }

    _handlePointerMove(e) {
      const pt = this._getWorldPointFromEvent(e);
      this.state.hoverPoint = pt;
      if (this.state.throwCharge && this.state.phase === 'PLAYING') {
        this.state.throwCharge.x = pt.x;
        this.state.throwCharge.y = pt.y;
      }
    }

    _handlePointerUp(e) {
      if (this.state.phase !== 'PLAYING' || !this.state.throwCharge) {
        return;
      }
      const now = performance.now();
      const heldMs = now - this.state.throwCharge.startTime;
      const loft = clamp(
        (heldMs - BALL.CHARGE_MIN_MS) / (BALL.CHARGE_MAX_MS - BALL.CHARGE_MIN_MS),
        0,
        1
      );
      const pt = this._getWorldPointFromEvent(e);
      this.state.throwCharge = null;
      // Never throw the ball into the backfield (behind LOS)
      if (pt.y < 0) {
        return;
      }
      this._throwBall(pt.x, pt.y, loft);
    }

    _throwBall(targetX, targetY, loftAmount) {
      this.state.targetPoint = { x: targetX, y: targetY };
      const sThrowMod = this.state.seasonContext ? this.state.seasonContext.userOffMod : null;
      const effThrowSpeed = this.qb.throwSpeed * (sThrowMod ? sThrowMod.throwSpeedMult : 1);
      this.state.ball = new Football(
        this.qb.x,
        this.qb.y,
        targetX,
        targetY,
        effThrowSpeed,
        loftAmount,
        this.state.wind
      );
      this.state.passDiagnostics = {
        throwType: this.state.ball.throwType || 'BULLET',
        airDistance: Math.hypot(targetX - this.qb.x, targetY - this.qb.y),
        windMph: this.state.wind ? Math.round(Math.abs(this.state.wind.speedMph || 0)) : 0,
        closestWrDist: Infinity,
        closestWrZ: null,
        closestWrEligible: false,
        closestWrBallInBounds: false,
        closestWrInReachDist: Infinity,
        closestWrInReachZ: null,
        failedCatchAttempt: null,
      };
      for (const wr of this.state.receivers) {
        wr.attemptedCatch = false;
        wr.bestApproach = null;
        wr.prevApproachMetric = Infinity;
        wr.ballTrackTarget = null;
        wr.isAdjustingOverlap = false;
        wr.overlapDefender = null;
      }
      const diffConfig = DIFFICULTIES[this.state.difficulty] || DIFFICULTIES.medium;
      const frontReactDelay = diffConfig.frontReactDelay ?? 1.5;
      for (const def of this.state.defenders) {
        def.resetThrowState(targetX, targetY);
        if (def.behavior === 'front') {
          def.startFrontThrowReaction(frontReactDelay);
        }
      }
      this.state.phase = 'BALL_IN_FLIGHT';
      this.audio.playThrow(loftAmount);
    }

    _getDownRunKeyLevel(down) {
      if (this.state.mode !== 'full' && this.state.mode !== 'drill') return 0;
      if (this.state.difficulty === 'no_defense') return 0;
      const hist = this.state.downRunHistory && this.state.downRunHistory[down];
      if (!Array.isArray(hist) || hist.length < 2) return 0;
      const runs = hist.filter(Boolean).length;
      const ratio = runs / hist.length;
      if (runs >= 4 && ratio >= 0.80) return 1.0;
      if (runs >= 3 && ratio >= 0.75) return 0.85;
      if (hist.length === 2 && runs === 2) return 0.55;
      if (runs >= 2 && ratio >= 0.60) return 0.40;
      return 0;
    }

    _resolveTurn(result) {
      this.state.phase = 'TURN_RESULT';
      this.state.yac = null;
      this.state.throwCharge = null;
      this.state.resultTimestamp = performance.now();

      // Track per-down run tendency before Full Game / Drill advances the down
      if (
        (this.state.mode === 'full' || this.state.mode === 'drill') &&
        result.type !== 'SPIKE' &&
        result.type !== 'KNEEL'
      ) {
        const playDown = this.state.down;
        if (!this.state.downRunHistory) {
          this.state.downRunHistory = { 1: [], 2: [], 3: [], 4: [] };
        }
        if (Array.isArray(this.state.downRunHistory[playDown])) {
          const isRbRun =
            (result.type === 'RUN' || result.type === 'FUMBLE') && !result.isScramble;
          this.state.downRunHistory[playDown].push(isRbRun);
          if (this.state.downRunHistory[playDown].length > 6) {
            this.state.downRunHistory[playDown].shift();
          }
        }
      }

      // Track offensive tendencies for adaptive safety AI & front-defender anticipation
      if (!this.state.recentPlayTendencies) this.state.recentPlayTendencies = [];
      this.state.recentPlayTendencies.push({
        playId: this.lastPlayId,
        formation: this.state.playFormation,
        depth: this.state.currentPlayDepth || 'medium',
      });
      if (this.state.recentPlayTendencies.length > 8) {
        this.state.recentPlayTendencies.shift();
      }
      if (result.type === 'RUN') {
        const runYds = result.breakdown ? result.breakdown.yards : 0;
        this.state.shortPassStreak = 0;
        if (runYds >= 3) {
          this.state.runStreak = Math.min(4, this.state.runStreak + 1);
        }
      } else if (result.type === 'COMPLETE') {
        const passYds = result.breakdown ? result.breakdown.yards : 0;
        this.state.runStreak = Math.max(0, this.state.runStreak - 1);
        if (passYds <= 10) {
          this.state.shortPassStreak = Math.min(5, this.state.shortPassStreak + 1);
        } else {
          this.state.shortPassStreak = 0;
        }
      } else {
        this.state.shortPassStreak = 0;
        this.state.runStreak = Math.max(0, this.state.runStreak - 1);
      }

      const prePlayYardLine = Math.round(this.state.yardLine || 25);
      const prePlayDownDist = this.state.downDistanceText || '';
      const prePlayYardsToGo = Math.round(this.state.yardsToGo || 10);
      const prePlayIsTwoPt = Boolean(this.state.full && this.state.full.isTwoPtAttempt);

      // Full Game mode: football rules, 20s runoff outside 2:00, hurry-up under 2:00, timeouts, PAT/2-pt, turnovers
      if (this.state.mode === 'full' && this.state.full) {
        this._resolveFullTurn(result);
        this._saveFullGame();
      }

      // Notify Online Same-Game Multiplayer after every play (compact last-play replay + drive log)
      if (
        this.state.seasonContext &&
        typeof this.state.seasonContext.onPlayComplete === 'function'
      ) {
        const samplePoints = (arr, maxPts = 16) => {
          if (!Array.isArray(arr) || arr.length === 0) return [];
          if (arr.length <= maxPts) return arr;
          const out = [];
          for (let i = 0; i < maxPts; i++) {
            const idx = Math.round((i / (maxPts - 1)) * (arr.length - 1));
            out.push(arr[idx]);
          }
          return out;
        };
        const ballPath =
          this.state.ball && Array.isArray(this.state.ball.trail)
            ? samplePoints(this.state.ball.trail, 16).map((p) => ({
                x: Math.round(p.x * 10) / 10,
                y: Math.round(p.y * 10) / 10,
                z: Math.round((p.z || 0) * 10) / 10,
              }))
            : [];
        const runPath =
          this.state.run && this.state.run.rb && Array.isArray(this.state.run.rb.trail)
            ? samplePoints(this.state.run.rb.trail, 16).map((p) => ({
                x: Math.round(p.x * 10) / 10,
                y: Math.round(p.y * 10) / 10,
              }))
            : [];
        const f = this.state.full;
        const rawYds = result.breakdown && Number.isFinite(result.breakdown.yards)
          ? Math.round(result.breakdown.yards)
          : 0;
        const yacYds = result.breakdown && Number.isFinite(result.breakdown.yacYards)
          ? Math.max(0, Math.round(result.breakdown.yacYards))
          : 0;
        const lastPlay = {
          type: prePlayIsTwoPt ? 'TWO_PT' : result.type,
          label: result.label || result.type,
          yards: rawYds,
          yacYards: yacYds,
          yardsToGo: prePlayYardsToGo,
          isTwoPt: prePlayIsTwoPt,
          good: prePlayIsTwoPt ? Boolean(result.isTwoPtGood) : undefined,
          isTouchdown: Boolean(result.isTouchdown),
          playName: this.state.playName || '',
          downDist: prePlayIsTwoPt ? '2-PT TRY' : prePlayDownDist,
          startYardLine: prePlayYardLine,
          endYardLine: clamp(prePlayYardLine + rawYds, 1, 100),
          qb: { x: Math.round(this.qb.x * 10) / 10, y: Math.round(this.qb.y * 10) / 10 },
          impactPoint: result.impactPoint
            ? {
                x: Math.round(result.impactPoint.x * 10) / 10,
                y: Math.round(result.impactPoint.y * 10) / 10,
              }
            : null,
          callouts: Array.isArray(result.callouts) ? result.callouts.slice(0, 2) : [],
          ballPath,
          runPath,
          receivers: (this.state.receivers || []).map((w) => ({
            x: Math.round(w.x * 10) / 10,
            y: Math.round(w.y * 10) / 10,
          })),
          defenders: (this.state.defenders || []).slice(0, 7).map((d) => ({
            x: Math.round(d.x * 10) / 10,
            y: Math.round(d.y * 10) / 10,
          })),
          quarter: f ? f.quarter : 1,
          clockSec: f ? Math.round(f.clockSec) : 0,
          playerScore: f ? f.playerScore : 0,
          cpuScore: f ? f.cpuScore : 0,
        };
        try {
          this.state.seasonContext.onPlayComplete(lastPlay, this._buildFullGameSnapshot());
        } catch (_e) {
          // Never interrupt gameplay for async sync errors
        }
      }

      // 2-Minute Drill clock, 4-down/10-yard & moving-LOS management
      if (this.state.mode === 'drill') {
        if (result.type === 'COMPLETE' || result.type === 'RUN') {
          if (result.isTouchdown) {
            this.state.touchdowns += 1;
            this.state.drillClockRunning = false;
            result.clockNote = 'CLOCK STOPPED — TOUCHDOWN!';
            this.state.pendingDrillAdvance = {
              isTouchdown: true,
              needsHurryUp: false,
            };
          } else {
            const cx = result.impactPoint ? result.impactPoint.x : FIELD.WIDTH / 2;
            const nearSideline =
              Boolean(result.outOfBounds) ||
              cx <= GAME.SIDELINE_CLOCK_STOP_YDS ||
              cx >= FIELD.WIDTH - GAME.SIDELINE_CLOCK_STOP_YDS;
            const rawYards = result.breakdown ? result.breakdown.yards : 0;
            const gained = result.type === 'RUN' ? Math.round(rawYards) : Math.max(0, Math.round(rawYards));
            const nextYardLine = clamp(
              this.state.yardLine + gained,
              1,
              GAME.DRILL_GOAL_LINE_YARD - 1
            );
            const actualGain = nextYardLine - this.state.yardLine;
            const nextQbX = clamp(cx, FIELD.HASH_LEFT, FIELD.HASH_RIGHT);

            const gotFirstDown = actualGain >= this.state.yardsToGo;
            let nextDown;
            let nextYardsToGo;
            if (gotFirstDown) {
              nextDown = 1;
              nextYardsToGo = Math.min(10, GAME.DRILL_GOAL_LINE_YARD - nextYardLine);
              result.callouts = result.callouts || [];
              if (!result.callouts.includes('FIRST DOWN!')) {
                result.callouts.unshift('FIRST DOWN!');
                result.callouts = result.callouts.slice(0, 2);
              }
            } else {
              nextDown = this.state.down + 1;
              nextYardsToGo = Math.max(1, this.state.yardsToGo - actualGain);
            }

            if (nextDown > 4) {
              // Short of the sticks on 4th down — Turnover on Downs ends the game
              this.state.drillClockRunning = false;
              this.state.drillEndReason = 'TURNOVER ON DOWNS';
              result.endsDrillGame = 'TURNOVER ON DOWNS';
              result.needsHurryUp = false;
              result.clockNote = 'TURNOVER ON DOWNS — GAME OVER';
              this.state.pendingDrillAdvance = null;
            } else if (nearSideline) {
              this.state.drillClockRunning = false;
              result.clockNote = 'CLOCK STOPPED — SIDELINE!';
              result.needsHurryUp = false;
              result.callouts = result.callouts || [];
              if (!result.callouts.includes('SIDELINE STOP!')) {
                result.callouts.unshift('SIDELINE STOP!');
                result.callouts = result.callouts.slice(0, 2);
              }
              this.state.pendingDrillAdvance = {
                yardsGained: gained,
                nextYardLine,
                nextDown,
                nextYardsToGo,
                nextQbX,
                isTouchdown: false,
                needsHurryUp: false,
              };
            } else {
              // Completed in bounds: clock stays running, keep same personnel & hustle to new LOS
              result.needsHurryUp = true;
              this.state.pendingDrillAdvance = {
                yardsGained: gained,
                nextYardLine,
                nextDown,
                nextYardsToGo,
                nextQbX,
                isTouchdown: false,
                needsHurryUp: true,
              };
            }
          }
        } else if (result.type === 'INTERCEPTION' || result.type === 'FUMBLE') {
          // Turnover immediately ends the 2-Minute Drill
          const reason = result.type === 'FUMBLE' ? 'FUMBLE LOST' : 'INTERCEPTION';
          this.state.drillClockRunning = false;
          this.state.drillEndReason = reason;
          result.endsDrillGame = reason;
          result.clockNote = `${reason} — GAME OVER`;
          this.state.pendingDrillAdvance = null;
        } else if (
          result.type === 'INCOMPLETE' ||
          result.type === 'KNOCKDOWN' ||
          result.type === 'LASER_DESTROYED' ||
          result.type === 'SACK'
        ) {
          if (result.type === 'SACK') {
            this.state.drillClock = Math.max(
              0,
              this.state.drillClock - GAME.DRILL_SACK_TIME_PENALTY
            );
          } else {
            this.state.drillClockRunning = false;
          }

          const nextDown = this.state.down + 1;
          if (nextDown > 4) {
            this.state.drillClockRunning = false;
            this.state.drillEndReason = 'TURNOVER ON DOWNS';
            result.endsDrillGame = 'TURNOVER ON DOWNS';
            result.clockNote = 'TURNOVER ON DOWNS — GAME OVER';
            this.state.pendingDrillAdvance = null;
          } else {
            let nextYardLine = this.state.yardLine;
            let nextYardsToGo = this.state.yardsToGo;
            if (result.type === 'SACK') {
              nextYardLine = Math.max(1, this.state.yardLine - GAME.DRILL_SACK_YARD_LOSS);
              const actualLoss = this.state.yardLine - nextYardLine;
              nextYardsToGo = this.state.yardsToGo + actualLoss;
            }
            this.state.pendingDrillAdvance = {
              yardsGained: 0,
              nextYardLine,
              nextDown,
              nextYardsToGo,
              nextQbX: this.qb.x,
              isTouchdown: false,
              needsHurryUp: false,
            };
            result.clockNote =
              result.type === 'SACK'
                ? `-${GAME.DRILL_SACK_YARD_LOSS} YDS  •  -${GAME.DRILL_SACK_TIME_PENALTY}s CLOCK PENALTY`
                : 'CLOCK STOPPED';
          }
        }
      }

      this.state.lastResult = result;
      this.state.score += result.points;
      this.state.turnScores.push({
        turn: this.state.turn,
        points: result.points,
        type: result.type,
        yards: result.breakdown ? result.breakdown.yards : 0,
      });

      // Audio & visual juice
      const isTurnoverOnDowns =
        result.endsDrillGame === 'TURNOVER ON DOWNS' ||
        (this.state.mode === 'full' &&
          this.state.full &&
          this.state.full.pendingAdvance &&
          this.state.full.pendingAdvance.type === 'turnover');
      const isFirstDown =
        Array.isArray(result.callouts) && result.callouts.includes('FIRST DOWN!');
      const gainedYds = result.breakdown ? result.breakdown.yards : 0;

      if (result.type === 'COMPLETE' || result.type === 'RUN') {
        if (prePlayIsTwoPt && result.isTwoPtGood) {
          this.audio.playTouchdown();
          this.audio.playCrowdForPlayerEvent('good', 'medium');
          if (typeof this.audio.announceClip === 'function') {
            this.audio.announceClip('two_pt_good', { delayMs: 160, emphatic: true });
          }
          this._triggerFx({ flashColor: 'rgba(34, 197, 94, 0.30)' });
        } else if (result.isTouchdown) {
          this.audio.playTouchdown();
          this.audio.playCrowdForPlayerEvent('good', 'big');
          if (
            this.audio.isUserHome &&
            !this.audio.isNeutralSite &&
            typeof this.audio.playStadiumOrgan === 'function'
          ) {
            this.audio.playStadiumOrgan('td_fanfare');
          }
          if (typeof this.audio.announceEvent === 'function') {
            this.audio.announceEvent('touchdown');
          }
          this._triggerFx({ flashColor: 'rgba(34, 197, 94, 0.30)' });
        } else if (prePlayIsTwoPt) {
          this.audio.playNegative(false);
          this.audio.playCrowdForPlayerEvent('bad', 'medium');
          if (typeof this.audio.announceClip === 'function') {
            this.audio.announceClip('two_pt_fail', { delayMs: 140, emphatic: false });
          }
          this._triggerFx({ shake: 5, flashColor: 'rgba(239, 68, 68, 0.18)' });
        } else if (result.type === 'RUN' && result.breakdown && result.breakdown.yards <= 0) {
          this.audio.playNegative(false);
          this.audio.playCrowdForPlayerEvent('bad', isTurnoverOnDowns ? 'medium' : 'small');
          if (isTurnoverOnDowns && typeof this.audio.announceClip === 'function') {
            this.audio.announceClip('turnover_downs', { delayMs: 160, emphatic: true });
          }
          this._triggerFx({ shake: 5, flashColor: 'rgba(239, 68, 68, 0.18)' });
        } else {
          this.audio.playComplete(result.points);
          if (isTurnoverOnDowns) {
            this.audio.playCrowdForPlayerEvent('bad', 'medium');
            if (typeof this.audio.announceClip === 'function') {
              this.audio.announceClip('turnover_downs', { delayMs: 160, emphatic: true });
            }
          } else if (isFirstDown || gainedYds >= 20) {
            this.audio.playCrowdForPlayerEvent('good', 'medium');
          }
        }
      } else if (result.type === 'INTERCEPTION' || result.type === 'FUMBLE') {
        this.audio.playNegative(true);
        this.audio.playCrowdForPlayerEvent('bad', 'big');
        if (typeof this.audio.announceClip === 'function') {
          this.audio.announceClip(
            result.type === 'FUMBLE' ? 'fumble' : 'interception',
            { delayMs: 160, emphatic: true }
          );
        }
        this._triggerFx({ shake: 9, flashColor: 'rgba(239, 68, 68, 0.32)' });
      } else if (result.type === 'SACK') {
        this.audio.playNegative(false);
        this.audio.playCrowdForPlayerEvent('bad', isTurnoverOnDowns ? 'medium' : 'small');
        if (typeof this.audio.announceClip === 'function') {
          this.audio.announceClip(
            prePlayIsTwoPt ? 'two_pt_fail' : isTurnoverOnDowns ? 'turnover_downs' : 'sack',
            { delayMs: 150, emphatic: true }
          );
        }
        this._triggerFx({ shake: 8, flashColor: 'rgba(239, 68, 68, 0.22)' });
      } else if (result.type === 'LASER_DESTROYED') {
        this.audio.playLaserExplosion();
        this.audio.playCrowdForPlayerEvent('bad', 'big');
        this._triggerFx({ shake: 12, flashColor: 'rgba(255, 77, 46, 0.36)' });
      } else if (result.type === 'KNOCKDOWN') {
        this.audio.playIncomplete();
        if (prePlayIsTwoPt && typeof this.audio.announceClip === 'function') {
          this.audio.announceClip('two_pt_fail', { delayMs: 140, emphatic: false });
        } else if (isTurnoverOnDowns) {
          this.audio.playCrowdForPlayerEvent('bad', 'medium');
          if (typeof this.audio.announceClip === 'function') {
            this.audio.announceClip('turnover_downs', { delayMs: 160, emphatic: true });
          }
        }
        this._triggerFx({ shake: 4 });
      } else {
        this.audio.playIncomplete();
        if (prePlayIsTwoPt && typeof this.audio.announceClip === 'function') {
          this.audio.announceClip('two_pt_fail', { delayMs: 140, emphatic: false });
        } else if (isTurnoverOnDowns) {
          this.audio.playCrowdForPlayerEvent('bad', 'medium');
          if (typeof this.audio.announceClip === 'function') {
            this.audio.announceClip('turnover_downs', { delayMs: 160, emphatic: true });
          }
        }
      }

      // Referee whistle blowing the play dead (skip on Touchdown / 2-pt good / Laser)
      if (
        !result.isTouchdown &&
        !(prePlayIsTwoPt && result.isTwoPtGood) &&
        result.type !== 'LASER_DESTROYED' &&
        typeof this.audio.playWhistle === 'function'
      ) {
        this.audio.playWhistle('short', 0.14);
      }

      this._updateHUD();
      if (
        (result.type === 'INCOMPLETE' || result.type === 'KNOCKDOWN') &&
        result.incompleteInfo
      ) {
        this._showIncompleteInfo(result.incompleteInfo);
      } else {
        this._hideIncompleteInfo();
      }
    }

    _hideIncompleteInfo() {
      if (this.incompleteInfoWrapEl) this.incompleteInfoWrapEl.classList.add('hidden');
      if (this.incompleteInfoPopoverEl) this.incompleteInfoPopoverEl.classList.add('hidden');
      if (this.incompleteInfoBtnEl) this.incompleteInfoBtnEl.setAttribute('aria-expanded', 'false');
    }

    _positionIncompleteInfo() {
      if (!this.incompleteInfoWrapEl) return;
      const rect = this.renderer && this.renderer.lastResultBannerRect;
      if (rect && Number.isFinite(rect.top)) {
        this.incompleteInfoWrapEl.style.top = `${Math.max(8, Math.round(rect.top + 8))}px`;
      } else {
        this.incompleteInfoWrapEl.style.top = '64%';
      }
    }

    _showIncompleteInfo(info) {
      if (!this.incompleteInfoWrapEl || !info) return;
      if (this.incompleteInfoTitleEl) {
        this.incompleteInfoTitleEl.textContent = info.title || 'INCOMPLETE PASS DETAILS';
      }
      if (this.incompleteInfoSummaryEl) {
        this.incompleteInfoSummaryEl.textContent = info.summary || '';
      }
      if (this.incompleteInfoRowsEl) {
        this.incompleteInfoRowsEl.innerHTML = '';
        for (const row of info.rows || []) {
          const rowEl = document.createElement('div');
          rowEl.className = 'incomplete-info-row';
          const kEl = document.createElement('span');
          kEl.className = 'incomplete-info-k';
          kEl.textContent = row.label;
          const vEl = document.createElement('span');
          vEl.className = `incomplete-info-v${row.tone ? ` ${row.tone}` : ''}`;
          vEl.textContent = row.value;
          rowEl.appendChild(kEl);
          rowEl.appendChild(vEl);
          this.incompleteInfoRowsEl.appendChild(rowEl);
        }
      }
      if (this.incompleteInfoPopoverEl) {
        this.incompleteInfoPopoverEl.classList.add('hidden');
      }
      if (this.incompleteInfoBtnEl) {
        this.incompleteInfoBtnEl.setAttribute('aria-expanded', 'false');
      }
      this.incompleteInfoWrapEl.classList.remove('hidden');
      requestAnimationFrame(() => this._positionIncompleteInfo());
    }

    _buildNoCatchIncompleteInfo(ball) {
      const diag = this.state.passDiagnostics || {};
      const throwTag = diag.throwType || (ball && ball.throwType) || 'BULLET';
      const airDistStr = Number.isFinite(diag.airDistance)
        ? `${diag.airDistance.toFixed(1)} yds`
        : '--';
      const windStr = diag.windMph > 0 ? `${diag.windMph} mph` : 'Calm';

      if (diag.failedCatchAttempt) {
        const a = diag.failedCatchAttempt;
        return {
          title: 'INCOMPLETE — CATCH ROLL MISSED',
          summary: a.inOnTargetZone
            ? `Uncontested drop on an on-target throw (${(a.finalProb * 100).toFixed(1)}% catch chance, rolled ${(a.roll * 100).toFixed(1)}%).`
            : `Off-target catch attempt missed (${(a.finalProb * 100).toFixed(1)}% catch chance, rolled ${(a.roll * 100).toFixed(1)}%).`,
          rows: [
            { label: 'Throw', value: `${throwTag} • ${airDistStr} • Wind: ${windStr}` },
            { label: 'Catch Zone', value: a.inOnTargetZone ? 'On-Target (Green)' : 'Outer Halo (Off-Target)', tone: a.inOnTargetZone ? 'ok' : 'warn' },
            { label: 'Ball-to-WR Dist', value: `${a.dist.toFixed(2)} yds (Green ≤ ${CATCH.ON_TARGET_RADIUS}, Max ${CATCH.OUTER_RADIUS})`, tone: a.dist <= CATCH.ON_TARGET_RADIUS ? 'ok' : 'warn' },
            { label: 'Ball Height (Z)', value: `${a.z.toFixed(1)} ft (Green ${CATCH.ON_TARGET_Z_MIN}–${CATCH.ON_TARGET_Z_MAX}, Max ${CATCH.OUTER_Z_MIN}–${CATCH.OUTER_Z_MAX})`, tone: a.z >= CATCH.ON_TARGET_Z_MIN && a.z <= CATCH.ON_TARGET_Z_MAX ? 'ok' : 'warn' },
            { label: 'WR Catch Rating', value: `${Math.round(a.wrCatch * 100)}%` },
            { label: 'Catch Chance / Roll', value: `${(a.finalProb * 100).toFixed(1)}% (rolled ${(a.roll * 100).toFixed(1)}%)`, tone: 'warn' },
          ],
        };
      }

      const oob = ball && ball.isOutOfPlayBounds();
      const hasInReach = Number.isFinite(diag.closestWrInReachDist) && diag.closestWrInReachZ !== null;
      let summary = 'No receiver entered the catch window before the ball hit the turf.';
      let cause = 'Out of Reach';

      if (hasInReach && diag.closestWrInReachZ > CATCH.OUTER_Z_MAX) {
        cause = 'Overthrown (Too High)';
        summary = `Ball passed within ${diag.closestWrInReachDist.toFixed(2)} yds of WR, but at ${diag.closestWrInReachZ.toFixed(1)} ft (above ${CATCH.OUTER_Z_MAX.toFixed(1)} ft max catch height).`;
      } else if (hasInReach && diag.closestWrInReachZ < CATCH.OUTER_Z_MIN) {
        cause = 'Underthrown (Too Low)';
        summary = `Ball passed within ${diag.closestWrInReachDist.toFixed(2)} yds of WR, but at ${diag.closestWrInReachZ.toFixed(1)} ft (below ${CATCH.OUTER_Z_MIN.toFixed(1)} ft min catch height).`;
      } else if (hasInReach && (!diag.closestWrEligible || !diag.closestWrBallInBounds)) {
        cause = 'Out of Bounds';
        summary = 'Ball or receiver was out of bounds when passing within reach.';
      } else if (oob) {
        cause = 'Thrown Out of Bounds';
        summary = Number.isFinite(diag.closestWrDist)
          ? `Ball flew out of bounds (closest WR was ${diag.closestWrDist.toFixed(2)} yds away; max halo ${CATCH.OUTER_RADIUS} yds).`
          : 'Ball flew out of bounds.';
      } else if (Number.isFinite(diag.closestWrDist)) {
        summary = `Closest WR was ${diag.closestWrDist.toFixed(2)} yds away at closest point (max catch halo is ${CATCH.OUTER_RADIUS} yds).`;
      }

      const rows = [
        { label: 'Cause', value: cause, tone: 'warn' },
        { label: 'Throw', value: `${throwTag} • ${airDistStr} • Wind: ${windStr}` },
      ];
      if (Number.isFinite(diag.closestWrDist)) {
        rows.push({
          label: 'Closest WR Dist',
          value: `${diag.closestWrDist.toFixed(2)} yds (Max halo ${CATCH.OUTER_RADIUS} yds)`,
          tone: diag.closestWrDist <= CATCH.OUTER_RADIUS ? 'ok' : 'warn',
        });
      }
      if (diag.closestWrZ !== null) {
        rows.push({
          label: 'Ball Height @ Closest',
          value: `${diag.closestWrZ.toFixed(1)} ft (Catch window ${CATCH.OUTER_Z_MIN}–${CATCH.OUTER_Z_MAX} ft)`,
          tone:
            diag.closestWrZ >= CATCH.OUTER_Z_MIN && diag.closestWrZ <= CATCH.OUTER_Z_MAX
              ? 'ok'
              : 'warn',
        });
      }
      if (ball) {
        rows.push({
          label: 'Landing Spot',
          value: `X: ${ball.x.toFixed(1)} / ${FIELD.WIDTH.toFixed(1)} yds • Depth: ${ball.y.toFixed(1)} yds`,
        });
      }
      return {
        title: 'INCOMPLETE — NO CATCH WINDOW',
        summary,
        rows,
      };
    }

    _showEndScreen() {
      this._hideIncompleteInfo();
      this.state.phase = 'GAME_OVER';
      if (this.audio && typeof this.audio.stopAmbientCrowd === 'function') {
        this.audio.stopAmbientCrowd();
      }
      if (this.audio && typeof this.audio.playWhistle === 'function') {
        this.audio.playWhistle('double', 0.05);
      }
      if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
      if (this.decisionOverlayEl) this.decisionOverlayEl.classList.add('hidden');
      if (this.cpuDriveOverlayEl) this.cpuDriveOverlayEl.classList.add('hidden');
      if (this.state.mode === 'full' && this.state.full) {
        this._showFullEndScreen();
        return;
      }
      const diffLabel = DIFFICULTIES[this.state.difficulty].label;
      const modeLabel = MODES[this.state.mode].label;
      const weatherTag =
        this.state.weatherMode !== 'off'
          ? `  •  ${WEATHER.MODES[this.state.weatherMode].label}`
          : '';
      const playsCount = this.state.turnScores.length;
      const maxPossible = Math.max(1, playsCount) * GAME.MAX_TURN_SCORE;

      const countTag =
        this.state.mode === 'drill'
          ? `2:00 DRILL (${playsCount} PLAYS • ${this.state.touchdowns} TD${this.state.touchdowns === 1 ? '' : 'S'})`
          : `${this.state.totalTurns} ${this.state.totalTurns === 1 ? 'TURN' : 'TURNS'}`;

      this.endTitleEl.textContent =
        this.state.mode === 'drill' && this.state.drillEndReason
          ? this.state.drillEndReason
          : 'SESSION COMPLETE';
      this.endMetaEl.textContent = `${modeLabel}  •  ${diffLabel}  •  ${countTag}${weatherTag}`;
      this.finalScoreEl.textContent = formatNumber(this.state.score);
      this.finalScoreMaxEl.textContent =
        this.state.mode === 'drill' ? 'PTS' : `/ ${formatNumber(maxPossible)}`;

      // Compute detailed session stats (only pass attempts count toward COMP/CMP%)
      const passAttempts = this.state.turnScores.filter((t) => isPassAttemptType(t.type));
      const completions = passAttempts.filter((t) => t.type === 'COMPLETE');
      const runs = this.state.turnScores.filter((t) => t.type === 'RUN' || t.type === 'FUMBLE');
      const rushYds = Math.round(runs.reduce((sum, t) => sum + (t.yards || 0), 0));
      const rushAvg = runs.length > 0 ? (rushYds / runs.length).toFixed(1) : '0.0';
      const ints = this.state.turnScores.filter((t) => t.type === 'INTERCEPTION').length;
      const compPct =
        passAttempts.length > 0
          ? Math.round((completions.length / passAttempts.length) * 100)
          : 0;
      const avgYds =
        completions.length > 0
          ? (
              completions.reduce((sum, t) => sum + t.yards, 0) / completions.length
            ).toFixed(1)
          : '0.0';
      const longest =
        completions.length > 0
          ? Math.max(...completions.map((t) => t.yards)).toFixed(1)
          : '0.0';

      const pctOfMax = maxPossible > 0 ? this.state.score / maxPossible : 0;
      let grade = 'D';
      if (pctOfMax >= 0.80) grade = 'S';
      else if (pctOfMax >= 0.65) grade = 'A';
      else if (pctOfMax >= 0.50) grade = 'B';
      else if (pctOfMax >= 0.35) grade = 'C';

      if (global.QBAnalytics) {
        global.QBAnalytics.track('game_complete', {
          mode: this.state.mode,
          difficulty: this.state.difficulty,
          weather: this.state.weatherMode,
          score: Math.round(this.state.score || 0),
          plays: playsCount,
          touchdowns: this.state.touchdowns || 0,
          grade,
        });
      }

      const stats = [
        { label: 'COMP', value: `${completions.length}/${passAttempts.length} (${compPct}%)` },
        { label: 'PASS AVG', value: avgYds },
        { label: 'LONGEST', value: longest },
        { label: 'INTS', value: String(ints) },
        { label: 'RUSH', value: `${runs.length} ATT • ${rushYds} YDS` },
        { label: 'RUSH AVG', value: rushAvg },
        {
          label: 'GRADE',
          value: grade,
          cls: grade === 'S' ? 'grade-s' : grade === 'D' ? 'grade-d' : '',
        },
      ];

      this.sessionStatsEl.innerHTML = '';
      for (const s of stats) {
        const cell = document.createElement('div');
        cell.className = 'stat-cell';

        const lbl = document.createElement('span');
        lbl.className = 'stat-label';
        lbl.textContent = s.label;

        const val = document.createElement('span');
        val.className = `stat-value${s.cls ? ' ' + s.cls : ''}`;
        val.textContent = s.value;

        cell.appendChild(lbl);
        cell.appendChild(val);
        this.sessionStatsEl.appendChild(cell);
      }

      this.turnBreakdownEl.innerHTML = '';
      for (const item of this.state.turnScores) {
        const pill = document.createElement('div');
        pill.className = 'turn-pill';

        const lbl = document.createElement('span');
        lbl.className = 'turn-pill-label';
        lbl.textContent = `T${item.turn}`;

        const val = document.createElement('span');
        if (item.points < 0) {
          val.className = 'turn-pill-value negative';
          val.textContent = `${item.points}`;
        } else if (item.points > 0) {
          val.className = 'turn-pill-value';
          val.textContent = `+${item.points}`;
        } else {
          val.className = 'turn-pill-value zero';
          val.textContent = '0';
        }

        pill.appendChild(lbl);
        pill.appendChild(val);
        this.turnBreakdownEl.appendChild(pill);
      }

      this.state.endScreenTimestamp = performance.now();
      this.playAgainBtn.disabled = true;
      this.endMenuBtn.disabled = true;
      if (this._endLockoutTimer) {
        clearTimeout(this._endLockoutTimer);
      }
      this._endLockoutTimer = setTimeout(() => {
        this._endLockoutTimer = null;
        this.playAgainBtn.disabled = false;
        this.endMenuBtn.disabled = false;
      }, GAME.END_SCREEN_LOCKOUT_MS);

      this.endOverlayEl.classList.remove('hidden');
    }

    _loop(timestamp) {
      if (!this._lastFrameTime) {
        this._lastFrameTime = timestamp;
      }
      const rawDt = (timestamp - this._lastFrameTime) / 1000;
      this._lastFrameTime = timestamp;
      const dt = Math.min(rawDt, 0.05);

      this._update(dt);
      this.renderer.render(this.state);

      requestAnimationFrame((ts) => this._loop(ts));
    }

    _update(dt) {
      if (this.state.paused) return;

      this.state.windTime += dt;

      // Decay screen shake, flash, and pump fake timers
      if (this.state.fx.shakeTimer > 0) {
        this.state.fx.shakeTimer = Math.max(0, this.state.fx.shakeTimer - dt);
      }
      if (this.state.fx.flashTimer > 0) {
        this.state.fx.flashTimer = Math.max(0, this.state.fx.flashTimer - dt);
      }
      if (this.state.pumpFakeRecovery > 0) {
        this.state.pumpFakeRecovery = Math.max(0, this.state.pumpFakeRecovery - dt);
      }
      if (this.state.pumpFakeFx) {
        this.state.pumpFakeFx.timer -= dt;
        if (this.state.pumpFakeFx.timer <= 0) {
          this.state.pumpFakeFx = null;
        }
      }
      if (this.state.laserFx) {
        const fx = this.state.laserFx;
        fx.elapsed += dt;
        for (const p of fx.particles) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= Math.pow(0.18, dt);
          p.vy *= Math.pow(0.18, dt);
        }
        if (fx.elapsed >= fx.explosionDuration) {
          this.state.laserFx = null;
        }
      }

      // Full Game live clock (runs during active play, and during PRE_SNAP/HURRY_UP inside last 2:00 of Q2/Q4/OT)
      if (
        this.state.mode === 'full' &&
        this.state.full &&
        this.state.full.clockRunning &&
        !this.state.full.isTwoPtAttempt &&
        this.state.phase !== 'MENU' &&
        this.state.phase !== 'GAME_OVER' &&
        this.state.phase !== 'TURN_RESULT' &&
        (this.decisionOverlayEl ? this.decisionOverlayEl.classList.contains('hidden') : true) &&
        (this.cpuDriveOverlayEl ? this.cpuDriveOverlayEl.classList.contains('hidden') : true) &&
        !(this.fgMinigame && this.fgMinigame.isActive())
      ) {
        const f = this.state.full;
        const activeOnField =
          this.state.phase === 'PLAYING' ||
          this.state.phase === 'BALL_IN_FLIGHT' ||
          this.state.phase === 'YAC_RUN' ||
          this.state.phase === 'RPO_RUN' ||
          this.state.phase === 'HURRY_UP';
        const preSnapRunning = this.state.phase === 'PRE_SNAP';

        if (activeOnField || preSnapRunning) {
          const prevClk = f.clockSec;
          const clockScale =
            this.state.phase === 'HURRY_UP' ? GAME.DRILL_HURRY_UP_TIME_SCALE : 1.0;
          const isBetweenPlays =
            this.state.phase === 'PRE_SNAP' || this.state.phase === 'HURRY_UP';
          let step = dt * clockScale;

          if (isBetweenPlays) {
            const maxPlayClk = FULL_GAME.PLAY_CLOCK_MAX_SEC || 40.0;
            const burned = f.playClockBurned || 0;
            const remainingPlayClk = Math.max(0, maxPlayClk - burned);
            step = Math.min(step, remainingPlayClk);
            f.playClockBurned = burned + step;
          } else {
            // Active play resets the play-clock runoff counter for the next snap
            f.playClockBurned = 0;
          }

          f.clockSec = Math.max(0, f.clockSec - step);

          // Clean 2-minute warning stop in Q2 & Q4 when crossing 2:00 during pre-snap/hurry-up
          if (
            (f.quarter === 2 || f.quarter === 4) &&
            !f.twoMinWarningDone &&
            f.clockSec <= FULL_GAME.TWO_MIN_WARNING &&
            isBetweenPlays
          ) {
            if (prevClk > FULL_GAME.TWO_MIN_WARNING) {
              f.clockSec = FULL_GAME.TWO_MIN_WARNING;
            }
            this._showTwoMinWarningModal(() => {
              this._saveFullGame();
            });
            return;
          }

          this._updateDrillClockHUD();

          if (f.clockSec <= 0 && isBetweenPlays) {
            f.clockRunning = false;
            this.state.hurryUp = null;
            this._handleFullQuarterExpired();
            return;
          }

          // Cap pre-snap clock bleed at 40s (play clock max) without delay-of-game penalty
          if (
            isBetweenPlays &&
            (f.playClockBurned || 0) >= (FULL_GAME.PLAY_CLOCK_MAX_SEC || 40.0)
          ) {
            f.clockRunning = false;
          }
        }
      }

      // 2-Minute Drill live clock (paused on TURN_RESULT score pop-up; resumes on click)
      if (
        this.state.mode === 'drill' &&
        this.state.drillClockRunning &&
        this.state.phase !== 'MENU' &&
        this.state.phase !== 'GAME_OVER' &&
        this.state.phase !== 'TURN_RESULT'
      ) {
        const clockScale =
          this.state.phase === 'HURRY_UP' ? GAME.DRILL_HURRY_UP_TIME_SCALE : 1.0;
        this.state.drillClock = Math.max(0, this.state.drillClock - dt * clockScale);
        this._updateDrillClockHUD();
        if (
          this.state.drillClock <= 0 &&
          (this.state.phase === 'PRE_SNAP' ||
            this.state.phase === 'TURN_RESULT' ||
            this.state.phase === 'HURRY_UP')
        ) {
          this.state.drillClockRunning = false;
          this.state.hurryUp = null;
          if (!this.state.drillEndReason) {
            this.state.drillEndReason = 'TIME EXPIRED';
          }
          this._showEndScreen();
          return;
        }
      }

      if (this.state.phase === 'HURRY_UP') {
        this._updateHurryUp(dt * GAME.DRILL_HURRY_UP_TIME_SCALE);
        this._updateCamera(dt);
        return;
      }

      if (this.state.phase === 'PRE_SNAP') {
        // Any defenders or Laser Robot still scrambling after a hurry-up keep hustling into position
        // (never exceeding their actual run speed; offside defenders sprint urgently to get onside)
        for (const def of this.state.defenders) {
          if (def._preSnapTarget) {
            const dx = def._preSnapTarget.x - def.x;
            const dy = def._preSnapTarget.y - def.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= 0.1) {
              def.x = def._preSnapTarget.x;
              def.y = def._preSnapTarget.y;
              def._preSnapTarget = null;
            } else {
              const maxRunSpeed = def.speed || DEFENSE.ZONE_LB_SPEED;
              const isOffside = def.y < (def.behavior === 'blitz' ? 2.2 : 0.9);
              const hustleSpeed = isOffside
                ? maxRunSpeed
                : Math.min(maxRunSpeed, maxRunSpeed * 0.85);
              const step = Math.min(dist, hustleSpeed * dt);
              def.x += (dx / dist) * step;
              def.y += (dy / dist) * step;
            }
          } else if (def.cornerCheat && def.cornerCheat.progress < 1) {
            if (def.cornerCheat.delay > 0) {
              def.cornerCheat.delay = Math.max(0, def.cornerCheat.delay - dt);
            } else {
              const dx = def.cornerCheat.targetX - def.x;
              const dy = def.cornerCheat.targetY - def.y;
              const dist = Math.hypot(dx, dy);
              if (dist <= 0.08) {
                def.x = def.cornerCheat.targetX;
                def.y = def.cornerCheat.targetY;
                def.cornerCheat.progress = 1;
              } else {
                const creepStep = Math.min(dist, 2.8 * dt);
                def.x += (dx / dist) * creepStep;
                def.y += (dy / dist) * creepStep;
                def.cornerCheat.progress = Math.min(1, def.cornerCheat.progress + dt * 0.9);
              }
            }
          }
        }
        if (this.state.laserRobot) {
          const lr = this.state.laserRobot;
          if (lr._preSnapTarget) {
            const dx = lr._preSnapTarget.x - lr.x;
            const dy = lr._preSnapTarget.y - lr.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= 0.1) {
              lr.x = lr._preSnapTarget.x;
              lr.y = lr._preSnapTarget.y;
              lr._preSnapTarget = null;
            } else {
              const step = Math.min(dist, GAME.DRILL_HURRY_UP_SPEED * 0.85 * dt);
              lr.x += (dx / dist) * step;
              lr.y += (dy / dist) * step;
            }
          }
          lr.update(dt);
        }
        this._updateCamera(dt);
        return;
      }

      if (this.state.phase === 'PLAYING') {
        this.state.postSnapElapsed += dt;
        if (
          !this.state.coverageRevealed &&
          this.state.postSnapElapsed >= this.state.readDelay
        ) {
          this.state.coverageRevealed = true;
        }

        if (this.state.throwCharge) {
          const heldMs = performance.now() - this.state.throwCharge.startTime;
          this.state.throwCharge.loft = clamp(
            (heldMs - BALL.CHARGE_MIN_MS) / (BALL.CHARGE_MAX_MS - BALL.CHARGE_MIN_MS),
            0,
            1
          );
        }

        this.state.sackTimer -= dt;
        const currentCeil = Math.max(0, Math.ceil(this.state.sackTimer));
        if (
          this._lastCountdownTick !== null &&
          currentCeil < this._lastCountdownTick &&
          currentCeil > 0
        ) {
          this.audio.playTick(this.state.isBlitz || currentCeil <= 1);
        }
        this._lastCountdownTick = currentCeil;

        if (this.state.rb) {
          if (this.state.postSnapElapsed <= RPO.HANDOFF_WINDOW_SEC) {
            this.state.rb.rpoOpen = true;
            this.state.rb.x = clamp(
              this.state.rb.x + this.state.rb.meshDir * 4.2 * dt,
              FIELD.SIDELINE_INBOUND_PAD + 1,
              FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD - 1
            );
            this.state.rb.y += 1.15 * dt;
          } else if (this.state.rb.rpoOpen) {
            this.state.rb.rpoOpen = false;
            this.state.rb.inPassPro = true;
            this._updateHUD();
          }
        }

        const defCtx = {
          qb: this.qb,
          receivers: this.state.receivers,
          ball: null,
          playableTopY: this._getPlayableTopY(),
        };
        for (const wr of this.state.receivers) {
          wr.update(dt);
        }
        for (const def of this.state.defenders) {
          def.update(dt, defCtx);
        }
        if (this.state.laserRobot) {
          this.state.laserRobot.update(dt);
        }
        this._enforceDefenderSeparation();
        this._updateDynamicReceiverCoverage(true);

        if (this.state.sackTimer <= 0) {
          this.state.sackTimer = 0;
          this._resolveTurn({
            type: 'SACK',
            label: 'SACKED!',
            points: 0,
          });
        }
        this._updateCamera(dt);
        return;
      }

      if (this.state.phase === 'BALL_IN_FLIGHT') {
        this.state.postSnapElapsed += dt;
        if (
          !this.state.coverageRevealed &&
          this.state.postSnapElapsed >= this.state.readDelay
        ) {
          this.state.coverageRevealed = true;
        }
        this._stepBallFlight(dt);
        this._updateDynamicReceiverCoverage(false);
      } else if (this.state.phase === 'YAC_RUN') {
        this._updateYacRun(dt);
      } else if (this.state.phase === 'RPO_RUN') {
        this._updateRpoRun(dt);
      }

      this._updateCamera(dt);
    }

    _updateDynamicReceiverCoverage(allowImprov) {
      const diffId = this.state.difficulty;
      const playableTopY = this._getPlayableTopY();
      const isDrill = this.state.mode === 'drill' || this.state.mode === 'full';
      const goalLineY = isDrill ? GAME.DRILL_GOAL_LINE_YARD - this.state.yardLine : Infinity;
      const maxImprovY = isDrill
        ? Math.min(playableTopY - 1.5, goalLineY + GAME.DRILL_END_ZONE_DEPTH - 1.5)
        : playableTopY - 2.0;

      const activeDefs = this.state.defenders.filter(
        (d) => d.behavior !== 'blitz' && d.isEligible(playableTopY)
      );

      for (const wr of this.state.receivers) {
        if (diffId === 'no_defense' || activeDefs.length === 0) {
          wr.liveCoverage = 'green';
          continue;
        }

        let minDist = Infinity;
        let tightCount = 0;
        let nearCount = 0;
        let laneBlocked = false;

        // Passing lane vector from QB to WR
        const qx = this.qb.x;
        const qy = this.qb.y;
        const vx = wr.x - qx;
        const vy = wr.y - qy;
        const segLenSq = vx * vx + vy * vy;

        for (const def of activeDefs) {
          const dist = Math.hypot(def.x - wr.x, def.y - wr.y);
          if (dist < minDist) minDist = dist;
          if (dist <= 3.6) tightCount += 1;
          if (dist <= 5.2) nearCount += 1;

          // Check if defender sits directly in the throwing lane between QB and WR
          if (!laneBlocked && segLenSq > 9) {
            const t = ((def.x - qx) * vx + (def.y - qy) * vy) / segLenSq;
            if (t > 0.25 && t < 0.98) {
              const px = qx + vx * t;
              const py = qy + vy * t;
              const perpDist = Math.hypot(def.x - px, def.y - py);
              if (perpDist <= 2.1 && dist <= 7.5) {
                laneBlocked = true;
              }
            }
          }
        }

        if (tightCount >= 2 || minDist <= 2.4 || (minDist <= 3.1 && laneBlocked)) {
          wr.liveCoverage = 'red';
        } else if (minDist <= 4.8 || nearCount >= 2 || laneBlocked) {
          wr.liveCoverage = 'yellow';
        } else {
          wr.liveCoverage = 'green';
        }

        // Post-route improvisation ("scramble drill"):
        // If receiver finished route, stood still briefly, and is NOT open,
        // randomly break across the field or go deep (hidden from QB — no route line!).
        if (
          allowImprov &&
          wr.finishedRoute &&
          !wr.improvTarget &&
          !wr.improvChecked &&
          !wr.ballTrackTarget &&
          wr.idleAtEndSec >= 0.35
        ) {
          if (wr.liveCoverage !== 'green') {
            wr.improvChecked = true;
            if (Math.random() < 0.65) {
              const canGoDeep = wr.y < maxImprovY - 5.5;
              const goDeep = canGoDeep && Math.random() < 0.45;
              if (goDeep) {
                const targetY = Math.min(maxImprovY, wr.y + 13 + Math.random() * 9);
                const driftX = (Math.random() - 0.5) * 9;
                wr.startImprovisation(wr.x + driftX, targetY);
              } else {
                // Cross the field to the opposite side to find open grass
                const goRight = wr.x < FIELD.WIDTH / 2;
                const targetX = goRight
                  ? FIELD.WIDTH - (4.5 + Math.random() * 6.5)
                  : 4.5 + Math.random() * 6.5;
                const targetY = Math.min(maxImprovY, wr.y + 1.0 + Math.random() * 3.5);
                wr.startImprovisation(targetX, targetY);
              }
            }
          }
        }
      }
    }

    _enforceDefenderSeparation() {
      const minX = FIELD.SIDELINE_INBOUND_PAD;
      const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;

      for (const wr of this.state.receivers) {
        wr.isAdjustingOverlap = false;
        wr.overlapDefender = null;
      }

      for (const def of this.state.defenders) {
        if (def.behavior === 'blitz') continue;
        for (const wr of this.state.receivers) {
          const minSep = def.radius + wr.radius + DEFENSE.COLLISION_BUFFER_YDS;
          const dx = def.x - wr.x;
          const dy = def.y - wr.y;
          const dist = Math.hypot(dx, dy);
          const isAdjustment = Boolean(wr.ballTrackTarget || def.ballTrackTarget);

          if (dist < minSep) {
            const nx = dist > 1e-4 ? dx / dist : 0;
            const ny = dist > 1e-4 ? dy / dist : 1;
            const push = minSep - dist;

            if (isAdjustment) {
              // Receiver cannot push the defender off the optimal spot:
              // If defender has established leverage on the target spot, WR yields; otherwise 50/50 body battle.
              let defShare = 0.5;
              if (def.ballTrackTarget) {
                const defDistToSpot = Math.hypot(
                  def.ballTrackTarget.x - def.x,
                  def.ballTrackTarget.y - def.y
                );
                const wrDistToSpot = Math.hypot(
                  def.ballTrackTarget.x - wr.x,
                  def.ballTrackTarget.y - wr.y
                );
                if (!def.isMoving && defDistToSpot < 0.5) {
                  defShare = 0.0; // Defender is planted on the optimal spot
                } else if (defDistToSpot < wrDistToSpot) {
                  defShare = 0.2; // Defender has inside leverage
                }
              }
              const wrShare = 1.0 - defShare;

              def.x = clamp(def.x + nx * push * defShare, minX, maxX);
              def.y += ny * push * defShare;
              wr.x = clamp(wr.x - nx * push * wrShare, minX, maxX);
              wr.y -= ny * push * wrShare;

              wr.isAdjustingOverlap = true;
              wr.overlapDefender = def;
            } else {
              def.x = clamp(def.x + nx * push, minX, maxX);
              def.y += ny * push;
            }
          } else if (isAdjustment && dist <= minSep + 0.15) {
            wr.isAdjustingOverlap = true;
            wr.overlapDefender = def;
          }
        }
      }
    }

    _triggerBallReactions(ball) {
      if (
        ball.reactionTriggered ||
        ball.throwDist < BALL.REACTION_MIN_THROW_YDS ||
        ball.distanceTraveled < BALL.REACTION_TRIGGER_AIR_YDS
      ) {
        return;
      }

      ball.reactionTriggered = true;
      const playableTopY = this._getPlayableTopY();
      const pred = ball.getPredictedLandingPoint();
      const landX = clamp(
        pred.x,
        FIELD.SIDELINE_INBOUND_PAD,
        FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD
      );
      const landY = clamp(pred.y, 0, playableTopY);

      // Targeted receiver (closest eligible WR/TE to predicted landing spot) reacts to ball
      let closestWr = null;
      let closestDist = 18.0;
      for (const wr of this.state.receivers) {
        if (!wr.isEligible(playableTopY)) continue;
        const d = Math.hypot(wr.x - landX, wr.y - landY);
        if (d < closestDist) {
          closestDist = d;
          closestWr = wr;
        }
      }

      if (!closestWr) return;

      // If the ball is on the receiver's remaining planned route AND they won't overrun it,
      // let them stay on their planned route (with normal planned-route turn penalties).
      // If they would overrun a slightly short deep ball on their route, let them adjust/slow down to meet it!
      const timeRemaining = Math.max(0.05, ball.flightTimeToTarget - ball.elapsed);
      const distToLand = Math.hypot(landX - closestWr.x, landY - closestWr.y);
      const onPlannedRoute = closestWr.isPointOnRemainingRoute(
        landX,
        landY,
        CATCH.ON_TARGET_RADIUS
      );
      const wouldOverrun =
        closestWr.speed * timeRemaining > distToLand + CATCH.ON_TARGET_RADIUS * 0.6;

      if (onPlannedRoute && !wouldOverrun) {
        return;
      }

      closestWr.startBallTrack(landX, landY);

      // Assigned defenders have a chance to notice and adjust to the ball (modified by opponent S)
      const sTrackMod = this.state.seasonContext ? this.state.seasonContext.userOffMod : null;
      const trackChance = clamp(
        DEFENSE.BALL_TRACK_CHANCE + (sTrackMod ? sTrackMod.sBallTrackDelta : 0),
        0.08,
        0.48
      );
      for (const def of this.state.defenders) {
        if (
          def.receiver === closestWr &&
          def.behavior !== 'zone_stay' &&
          def.isEligible(playableTopY)
        ) {
          if (Math.random() < trackChance) {
            def.startBallTrack(landX, landY);
          }
        }
      }
    }

    _stepBallFlight(dt) {
      const ball = this.state.ball;
      if (!ball) return;

      let remaining = dt;
      const stepSize = GAME.PHYSICS_SUBSTEP;

      while (remaining > 0 && this.state.phase === 'BALL_IN_FLIGHT') {
        const step = Math.min(stepSize, remaining);
        remaining -= step;

        this._triggerBallReactions(ball);

        if (this.state.rb) {
          if (this.state.postSnapElapsed <= RPO.HANDOFF_WINDOW_SEC) {
            this.state.rb.rpoOpen = true;
            this.state.rb.x = clamp(
              this.state.rb.x + this.state.rb.meshDir * 4.2 * dt,
              FIELD.SIDELINE_INBOUND_PAD + 1,
              FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD - 1
            );
            this.state.rb.y += 1.15 * dt;
          } else if (this.state.rb.rpoOpen) {
            this.state.rb.rpoOpen = false;
            this.state.rb.inPassPro = true;
            this._updateHUD();
          }
        }

        const defCtx = {
          qb: this.qb,
          receivers: this.state.receivers,
          ball,
          playableTopY: this._getPlayableTopY(),
        };
        for (const wr of this.state.receivers) {
          wr.update(step);
        }
        for (const def of this.state.defenders) {
          def.update(step, defCtx);
        }
        if (this.state.laserRobot) {
          this.state.laserRobot.update(step);
        }
        this._enforceDefenderSeparation();
        ball.update(step);

        if (
          this.state.laserRobot &&
          ball.elapsed > 0.04 &&
          this.state.laserRobot.containsPoint(ball.x, ball.y)
        ) {
          this._triggerLaserDestroy(ball);
          return;
        }

        const resolved = this._evaluateCatchStep(ball);
        if (resolved) {
          return;
        }

        if (ball.grounded || ball.isOutOfPlayBounds()) {
          const lateResolved = this._flushPendingAttempts();
          if (lateResolved) {
            return;
          }
          this._resolveTurn({
            type: 'INCOMPLETE',
            label: 'INCOMPLETE',
            points: 0,
            impactPoint: { x: ball.x, y: ball.y },
            incompleteInfo: this._buildNoCatchIncompleteInfo(ball),
          });
          return;
        }
      }
    }

    _triggerLaserDestroy(ball) {
      const robot = this.state.laserRobot;
      if (robot) {
        robot.angle = Math.atan2(ball.y - robot.y, ball.x - robot.x);
      }

      const particles = [];
      const colors = ['#ffffff', '#fde047', '#fb923c', '#ef4444', '#ff2e63'];
      for (let i = 0; i < 24; i++) {
        const ang = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.25;
        const spd = 4 + Math.random() * 14;
        particles.push({
          x: ball.x,
          y: ball.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 0.16 + Math.random() * 0.28,
          color: colors[i % colors.length],
        });
      }

      this.state.laserFx = {
        fromX: robot ? robot.x : ball.x,
        fromY: robot ? robot.y : ball.y,
        toX: ball.x,
        toY: ball.y,
        elapsed: 0,
        beamDuration: 0.42,
        explosionDuration: 0.95,
        particles,
      };

      this._resolveTurn({
        type: 'LASER_DESTROYED',
        label: 'INCOMPLETE - DESTROYED BY LASER!',
        points: 0,
        impactPoint: { x: ball.x, y: ball.y },
      });
    }

    _computeAccuracyScore(dist, z) {
      if (
        dist > CATCH.OUTER_RADIUS ||
        z < CATCH.OUTER_Z_MIN ||
        z > CATCH.OUTER_Z_MAX
      ) {
        return 0;
      }
      const latNorm = clamp(dist / CATCH.OUTER_RADIUS, 0, 1);
      const zNorm = clamp(Math.abs(z - CATCH.IDEAL_Z) / 3.0, 0, 1);
      const err = clamp(0.65 * latNorm + 0.35 * zNorm, 0, 1);
      return Math.round(SCORING.MAX_ACCURACY_POINTS * (1 - err));
    }

    _evaluateCatchStep(ball) {
      const playableTopY = this._getPlayableTopY();
      const ballInPlayableField =
        ball.x >= 0 &&
        ball.x <= FIELD.WIDTH &&
        ball.y <= playableTopY;

      for (const def of this.state.defenders) {
        if (def.attemptedPlay) continue;

        const eligible = def.isEligible(playableTopY) && ballInPlayableField;
        const dist = Math.hypot(ball.x - def.x, ball.y - def.y);
        const z = ball.z;
        const inHalo =
          eligible &&
          dist <= CATCH.OUTER_RADIUS &&
          z >= CATCH.OUTER_Z_MIN &&
          z <= CATCH.OUTER_Z_MAX;

        if (inHalo) {
          const latNorm = dist / CATCH.OUTER_RADIUS;
          const zNorm = Math.abs(z - CATCH.IDEAL_Z) / 3.0;
          const metric = Math.hypot(latNorm, zNorm * 0.75);

          if (metric < def.prevApproachMetric) {
            def.prevApproachMetric = metric;
            def.bestApproach = {
              dist,
              z,
              catchScore: this._computeAccuracyScore(dist, z),
              ballX: ball.x,
              ballY: ball.y,
            };
          } else if (def.bestApproach) {
            if (this._attemptDefenderPlay(def, def.bestApproach)) {
              return true;
            }
          }
        } else if (def.bestApproach) {
          if (this._attemptDefenderPlay(def, def.bestApproach)) {
            return true;
          }
        }
      }

      for (const wr of this.state.receivers) {
        if (wr.attemptedCatch) continue;

        const eligible = wr.isEligible(playableTopY) && ballInPlayableField;
        const dist = Math.hypot(ball.x - wr.x, ball.y - wr.y);
        const z = ball.z;
        if (this.state.passDiagnostics) {
          const pd = this.state.passDiagnostics;
          if (dist < pd.closestWrDist) {
            pd.closestWrDist = dist;
            pd.closestWrZ = z;
            pd.closestWrEligible = wr.isEligible(playableTopY);
            pd.closestWrBallInBounds = ballInPlayableField;
          }
          if (dist <= CATCH.OUTER_RADIUS && dist < pd.closestWrInReachDist) {
            pd.closestWrInReachDist = dist;
            pd.closestWrInReachZ = z;
          }
        }
        const inOuterHalo =
          eligible &&
          dist <= CATCH.OUTER_RADIUS &&
          z >= CATCH.OUTER_Z_MIN &&
          z <= CATCH.OUTER_Z_MAX;

        if (inOuterHalo) {
          const latNorm = dist / CATCH.OUTER_RADIUS;
          const zNorm = Math.abs(z - CATCH.IDEAL_Z) / 3.0;
          const metric = Math.hypot(latNorm, zNorm * 0.75);

          if (metric < wr.prevApproachMetric) {
            wr.prevApproachMetric = metric;
            wr.bestApproach = {
              dist,
              z,
              catchScore: this._computeAccuracyScore(dist, z),
              catchX: ball.x,
              catchY: wr.y,
              ballX: ball.x,
              ballY: ball.y,
              speedFactor: wr.isMoving ? wr.lastSpeedFactor : 0,
              dirX: wr.dirX,
              dirY: wr.dirY,
            };
          } else if (wr.bestApproach) {
            if (this._attemptReceiverCatch(wr, wr.bestApproach)) {
              return true;
            }
          }
        } else if (wr.bestApproach) {
          if (this._attemptReceiverCatch(wr, wr.bestApproach)) {
            return true;
          }
        }
      }

      return false;
    }

    _flushPendingAttempts() {
      for (const def of this.state.defenders) {
        if (!def.attemptedPlay && def.bestApproach) {
          if (this._attemptDefenderPlay(def, def.bestApproach)) return true;
        }
      }
      for (const wr of this.state.receivers) {
        if (!wr.attemptedCatch && wr.bestApproach) {
          if (this._attemptReceiverCatch(wr, wr.bestApproach)) return true;
        }
      }
      return false;
    }

    _bestReceiverScoreAt(ballX, ballY, z) {
      const playableTopY = this._getPlayableTopY();
      let best = 0;
      for (const wr of this.state.receivers) {
        if (!wr.isEligible(playableTopY)) continue;
        const d = Math.hypot(ballX - wr.x, ballY - wr.y);
        const s = this._computeAccuracyScore(d, z);
        if (s > best) best = s;
      }
      return best;
    }

    _nearestDefenderContest(ballX, ballY, z) {
      const playableTopY = this._getPlayableTopY();
      let maxDefScore = 0;
      let minDefDist = Infinity;
      let nearestDef = null;

      for (const def of this.state.defenders) {
        if (!def.isEligible(playableTopY)) continue;
        const d = Math.hypot(ballX - def.x, ballY - def.y);
        const s = this._computeAccuracyScore(d, z);
        if (d < minDefDist) {
          minDefDist = d;
          nearestDef = def;
        }
        if (s > maxDefScore) {
          maxDefScore = s;
        }
      }
      return { maxDefScore, minDefDist, nearestDef };
    }

    _attemptDefenderPlay(def, sample) {
      def.attemptedPlay = true;
      def.bestApproach = null;

      const defScore = sample.catchScore;
      const wrScore = this._bestReceiverScoreAt(sample.ballX, sample.ballY, sample.z);

      if (defScore <= wrScore || defScore <= 0) {
        return false;
      }

      const sIntMod = this.state.seasonContext ? this.state.seasonContext.userOffMod : null;
      const quality = clamp(defScore / SCORING.MAX_ACCURACY_POINTS, 0, 1);
      const intProb = clamp(
        DEFENSE.MAX_INTERCEPTION_PROB * quality * (sIntMod ? sIntMod.cbIntMult : 1),
        0.05,
        0.72
      );

      if (Math.random() < intProb) {
        this._resolveTurn({
          type: 'INTERCEPTION',
          label: 'INTERCEPTED!',
          points: SCORING.INTERCEPTION_PENALTY,
          defenderId: def.id,
          impactPoint: { x: sample.ballX, y: sample.ballY },
        });
        return true;
      }

      const knockdownProb = clamp(0.45 + 0.45 * quality, 0, 0.92);
      const knockdownRoll = Math.random();
      if (knockdownRoll < knockdownProb) {
        const pd = this.state.passDiagnostics || {};
        this._resolveTurn({
          type: 'KNOCKDOWN',
          label: 'PASS KNOCKED DOWN!',
          points: 0,
          defenderId: def.id,
          impactPoint: { x: sample.ballX, y: sample.ballY },
          incompleteInfo: {
            title: 'PASS KNOCKED DOWN BY DEFENDER',
            summary: `Defender beat receiver to the ball (Def score ${defScore} vs WR ${wrScore}) and triggered a knockdown (${Math.round(knockdownProb * 100)}% chance, rolled ${(knockdownRoll * 100).toFixed(1)}%).`,
            rows: [
              { label: 'Throw', value: `${pd.throwType || 'BULLET'}${Number.isFinite(pd.airDistance) ? ` • ${pd.airDistance.toFixed(1)} yds` : ''}` },
              { label: 'Def vs WR Score', value: `${defScore} vs ${wrScore} (out of ${SCORING.MAX_ACCURACY_POINTS})`, tone: 'warn' },
              { label: 'Def-to-Ball Dist', value: `${sample.dist.toFixed(2)} yds (Halo ≤ ${CATCH.OUTER_RADIUS} yds)` },
              { label: 'Ball Height (Z)', value: `${sample.z.toFixed(1)} ft (Window ${CATCH.OUTER_Z_MIN}–${CATCH.OUTER_Z_MAX} ft)` },
              { label: 'INT / PBU Odds', value: `INT ${Math.round(intProb * 100)}% (missed) → PBU ${Math.round(knockdownProb * 100)}%`, tone: 'warn' },
              { label: 'PBU Roll', value: `${(knockdownRoll * 100).toFixed(1)}% (needed < ${Math.round(knockdownProb * 100)}%)`, tone: 'warn' },
            ],
          },
        });
        return true;
      }

      return false;
    }

    _attemptReceiverCatch(wr, sample) {
      wr.attemptedCatch = true;
      wr.bestApproach = null;

      const { dist, z, catchY, catchScore, ballX, ballY } = sample;
      const { maxDefScore, minDefDist, nearestDef } = this._nearestDefenderContest(
        ballX,
        ballY,
        z
      );

      if (maxDefScore > catchScore && nearestDef && !nearestDef.attemptedPlay) {
        const defResolved = this._attemptDefenderPlay(nearestDef, {
          dist: minDefDist,
          z,
          catchScore: maxDefScore,
          ballX,
          ballY,
        });
        if (defResolved) return true;
      }

      // Stricter catch threshold when a defender is overlapping the receiver on a ball adjustment:
      // Moving requires accuracy score > 400; stopped requires > 475; otherwise pass is knocked down.
      if (wr.isAdjustingOverlap) {
        const overlapDef = wr.overlapDefender || nearestDef;
        const bothStopped = !wr.isMoving && (!overlapDef || !overlapDef.isMoving);
        const requiredScore = bothStopped
          ? DEFENSE.ADJUST_OVERLAP_STOPPED_SCORE
          : DEFENSE.ADJUST_OVERLAP_MOVING_SCORE;
        if (catchScore <= requiredScore) {
          const pd = this.state.passDiagnostics || {};
          this._resolveTurn({
            type: 'KNOCKDOWN',
            label: 'PASS KNOCKED DOWN!',
            points: 0,
            defenderId: overlapDef ? overlapDef.id : null,
            impactPoint: { x: ballX, y: ballY },
            incompleteInfo: {
              title: 'KNOCKDOWN — TIGHT OVERLAP COVERAGE',
              summary: `Defender overlapped receiver (${bothStopped ? 'stopped' : 'moving'}); accuracy score ${catchScore} did not exceed required > ${requiredScore}.`,
              rows: [
                { label: 'Throw', value: `${pd.throwType || 'BULLET'}${Number.isFinite(pd.airDistance) ? ` • ${pd.airDistance.toFixed(1)} yds` : ''}` },
                { label: 'Accuracy Score', value: `${catchScore} / ${SCORING.MAX_ACCURACY_POINTS} (needed > ${requiredScore})`, tone: 'warn' },
                { label: 'Ball-to-WR Dist', value: `${dist.toFixed(2)} yds (Green ≤ ${CATCH.ON_TARGET_RADIUS} yds)` },
                { label: 'Ball Height (Z)', value: `${z.toFixed(1)} ft (Ideal ${CATCH.IDEAL_Z.toFixed(1)} ft)` },
                { label: 'Nearest Defender', value: Number.isFinite(minDefDist) ? `${minDefDist.toFixed(2)} yds (${bothStopped ? 'Stopped' : 'Moving'})` : 'Overlapping', tone: 'warn' },
              ],
            },
          });
          return true;
        }
      }

      const inOnTargetZone =
        dist <= CATCH.ON_TARGET_RADIUS &&
        z >= CATCH.ON_TARGET_Z_MIN &&
        z <= CATCH.ON_TARGET_Z_MAX;

      let probability = 0;
      if (inOnTargetZone) {
        const centerFactor = 1.0 - 0.08 * Math.pow(dist / CATCH.ON_TARGET_RADIUS, 2);
        probability = clamp(centerFactor * wr.catch, 0, 1);
      } else {
        const latOverflow = Math.max(
          0,
          (dist - CATCH.ON_TARGET_RADIUS) / (CATCH.OUTER_RADIUS - CATCH.ON_TARGET_RADIUS)
        );
        const zOverflow = Math.max(
          0,
          (Math.abs(z - CATCH.IDEAL_Z) - 1.0) / (CATCH.OUTER_Z_MAX - CATCH.ON_TARGET_Z_MAX)
        );
        const combinedErr = Math.min(1, Math.hypot(latOverflow, zOverflow));
        probability = clamp(Math.pow(1 - combinedErr, 2.2) * 0.65 * wr.catch, 0, 1);
      }

      const baseProb = probability;
      let contested = false;
      let contestPenalty = 0;
      if (maxDefScore > 0 || minDefDist < DEFENSE.CONTEST_PROXIMITY_YDS) {
        contested = true;
        const scoreCloseness =
          catchScore > 0 ? clamp(maxDefScore / catchScore, 0, 1) : 0;
        const proxFactor = clamp(
          1 - minDefDist / DEFENSE.CONTEST_PROXIMITY_YDS,
          0,
          1
        );
        contestPenalty = Math.max(scoreCloseness * 0.58, proxFactor * 0.35);
        probability = clamp(probability * (1 - contestPenalty), 0.04, 1);
      }

      const catchRoll = Math.random();
      if (catchRoll <= probability) {
        const playableTopY = this._getPlayableTopY();
        const yardsToGoal = GAME.DRILL_GOAL_LINE_YARD - this.state.yardLine;
        const alreadyTd =
          (this.state.mode === 'drill' || this.state.mode === 'full') &&
          (catchY >= yardsToGoal - 0.35 ||
            this.state.yardLine + Math.round(catchY) >= GAME.DRILL_GOAL_LINE_YARD);

        const rawYac = alreadyTd ? 0 : this._computeInStrideYards(sample);
        const maxRunY =
          this.state.mode === 'drill' || this.state.mode === 'full'
            ? Math.min(playableTopY - 0.5, yardsToGoal + 1.5)
            : playableTopY - 0.25;
        const targetY = clamp(wr.y + rawYac, wr.y, Math.max(wr.y, maxRunY));
        const plannedYac = Math.max(0, targetY - wr.y);

        if (plannedYac >= CATCH.IN_STRIDE_MIN_YDS) {
          const minX = FIELD.SIDELINE_INBOUND_PAD;
          const maxX = FIELD.WIDTH - FIELD.SIDELINE_INBOUND_PAD;
          const driftX = (sample.dirX || 0) * Math.min(2.4, plannedYac * 0.32);
          const targetX = clamp(wr.x + driftX, minX, maxX);

          this.state.phase = 'YAC_RUN';
          this.state.yac = {
            wr,
            startX: wr.x,
            startY: wr.y,
            targetX,
            targetY,
            plannedYac,
            trail: [{ x: wr.x, y: wr.y }],
            trailTimer: 0,
            sample,
            minDefDist,
            throwType: this.state.ball ? this.state.ball.throwType : 'BULLET',
          };
          return true;
        }

        this._finalizeCompletion(wr, sample, minDefDist, 0);
        return true;
      }

      if (contested) {
        const pd = this.state.passDiagnostics || {};
        this._resolveTurn({
          type: 'KNOCKDOWN',
          label: 'PASS BROKEN UP - INCOMPLETE',
          points: 0,
          defenderId: nearestDef ? nearestDef.id : null,
          impactPoint: { x: ballX, y: ballY },
          incompleteInfo: {
            title: 'PASS BROKEN UP — CONTESTED CATCH',
            summary: `Contested catch roll failed (${(probability * 100).toFixed(1)}% final chance after -${Math.round(contestPenalty * 100)}% defender penalty; rolled ${(catchRoll * 100).toFixed(1)}%).`,
            rows: [
              { label: 'Throw', value: `${pd.throwType || 'BULLET'}${Number.isFinite(pd.airDistance) ? ` • ${pd.airDistance.toFixed(1)} yds` : ''}` },
              { label: 'Catch Zone', value: inOnTargetZone ? 'On-Target (Green)' : 'Outer Halo (Off-Target)', tone: inOnTargetZone ? 'ok' : 'warn' },
              { label: 'Ball-to-WR Dist', value: `${dist.toFixed(2)} yds (Green ≤ ${CATCH.ON_TARGET_RADIUS}, Max ${CATCH.OUTER_RADIUS})`, tone: dist <= CATCH.ON_TARGET_RADIUS ? 'ok' : 'warn' },
              { label: 'Ball Height (Z)', value: `${z.toFixed(1)} ft (Green ${CATCH.ON_TARGET_Z_MIN}–${CATCH.ON_TARGET_Z_MAX} ft)`, tone: z >= CATCH.ON_TARGET_Z_MIN && z <= CATCH.ON_TARGET_Z_MAX ? 'ok' : 'warn' },
              { label: 'Base Catch Prob', value: `${(baseProb * 100).toFixed(1)}% (WR catch ${Math.round(wr.catch * 100)}%)` },
              { label: 'Defender Contest', value: `-${Math.round(contestPenalty * 100)}% (Def ${minDefDist.toFixed(2)} yds • Score ${maxDefScore} vs ${catchScore})`, tone: 'warn' },
              { label: 'Final Prob / Roll', value: `${(probability * 100).toFixed(1)}% (rolled ${(catchRoll * 100).toFixed(1)}%)`, tone: 'warn' },
            ],
          },
        });
        return true;
      }

      if (this.state.passDiagnostics) {
        this.state.passDiagnostics.failedCatchAttempt = {
          inOnTargetZone,
          dist,
          z,
          wrCatch: wr.catch,
          baseProb,
          finalProb: probability,
          roll: catchRoll,
        };
      }

      return false;
    }

    _computeInStrideYards(sample) {
      const speedFactor = clamp(sample.speedFactor || 0, 0, 1);
      const dirY = Number.isFinite(sample.dirY) ? sample.dirY : 0;
      if (speedFactor <= 0.05 || dirY < -0.15) {
        return 0;
      }
      // Full 100% bonus (up to 10 yds) running vertically downfield; 50% (up to 5 yds) side-to-side
      const dirMult =
        CATCH.IN_STRIDE_LATERAL_MULT +
        (1 - CATCH.IN_STRIDE_LATERAL_MULT) * clamp(dirY, 0, 1);
      const sYacMod = this.state.seasonContext ? this.state.seasonContext.userOffMod : null;
      return CATCH.IN_STRIDE_MAX_YDS * speedFactor * dirMult * (sYacMod ? sYacMod.wrYacMult : 1);
    }

    _updateYacRun(dt) {
      const yac = this.state.yac;
      if (!yac || !yac.wr) return;
      const wr = yac.wr;

      const dx = yac.targetX - wr.x;
      const dy = yac.targetY - wr.y;
      const dist = Math.hypot(dx, dy);
      const runSpeed = Math.max(8.5, wr.speed * 1.06);

      if (dist > 0.08) {
        wr.dirX = dx / dist;
        wr.dirY = dy / dist;
        const step = Math.min(dist, runSpeed * dt);
        wr.x += wr.dirX * step;
        wr.y += wr.dirY * step;
        wr.isMoving = true;
      }

      // Defenders give chase toward the ball carrier
      for (const def of this.state.defenders) {
        if (def.behavior === 'blitz') continue;
        const ddx = wr.x - def.x;
        const ddy = wr.y - def.y;
        const dDist = Math.hypot(ddx, ddy);
        if (dDist > def.radius + wr.radius + 0.5) {
          const step = Math.min(dDist, def.speed * 0.85 * dt);
          def.x += (ddx / dDist) * step;
          def.y += (ddy / dDist) * step;
        }
      }

      yac.trailTimer += dt;
      if (yac.trailTimer >= 0.03) {
        yac.trailTimer = 0;
        yac.trail.push({ x: wr.x, y: wr.y });
      }

      const yardsToGoal = GAME.DRILL_GOAL_LINE_YARD - this.state.yardLine;
      const crossedGoal =
        (this.state.mode === 'drill' || this.state.mode === 'full') &&
        wr.y >= yardsToGoal + 0.35;

      if (dist <= 0.08 || crossedGoal) {
        if (!crossedGoal) {
          wr.x = yac.targetX;
          wr.y = yac.targetY;
        }
        wr.isMoving = false;
        yac.trail.push({ x: wr.x, y: wr.y });
        const actualYac = Math.max(0, wr.y - yac.startY);
        this._finalizeCompletion(
          wr,
          yac.sample,
          yac.minDefDist,
          actualYac,
          yac.throwType
        );
      }
    }

    _finalizeCompletion(wr, sample, minDefDist, yacYards = 0, throwTypeOverride = null) {
      const { dist, z, catchY, ballX, ballY } = sample;
      const finalY = yacYards > 0 ? wr.y : catchY;
      const finalX = yacYards > 0 ? wr.x : ballX;
      const impactY = yacYards > 0 ? wr.y : ballY;

      const yardsToGoal = GAME.DRILL_GOAL_LINE_YARD - this.state.yardLine;
      const isTouchdown =
        (this.state.mode === 'drill' || this.state.mode === 'full') &&
        (finalY >= yardsToGoal - 0.35 ||
          this.state.yardLine + Math.round(finalY) >= GAME.DRILL_GOAL_LINE_YARD);

      // End zone is the last yard: cap credited yards at the goal line on TDs
      const creditedY = isTouchdown ? yardsToGoal : finalY;
      const scoring = this._computeScore(creditedY, dist, z, isTouchdown, yacYards);
      const callouts = [];
      if (isTouchdown) {
        callouts.push(
          this.state.mode === 'full'
            ? this.state.full && this.state.full.isTwoPtAttempt
              ? '2-PT CONVERSION GOOD!'
              : 'TOUCHDOWN! +6'
            : 'TOUCHDOWN! +2,500'
        );
      }
      if (yacYards >= 3.0) {
        callouts.push(`IN STRIDE! +${yacYards.toFixed(1)} YAC`);
      }
      if (scoring.total >= 940 && !isTouchdown) callouts.push('PERFECT DIME!');
      if (scoring.topLineBonus && !isTouchdown) callouts.push('DEEP BOMB!');
      if (minDefDist < 2.75) callouts.push('THREADED THE NEEDLE!');
      if (this.state.isBlitz) callouts.push('BEAT THE BLITZ!');
      if (wr.pressOutcome === 'beat_press') callouts.push('BEAT THE PRESS!');

      const placementZone =
        dist <= CATCH.ON_TARGET_RADIUS
          ? { label: 'GREEN ZONE', color: '#22c55e' }
          : dist <= CATCH.MID_ZONE_RADIUS
            ? { label: 'YELLOW ZONE', color: '#eab308' }
            : { label: 'RED ZONE', color: '#ef4444' };

      this._resolveTurn({
        type: 'COMPLETE',
        label: isTouchdown ? 'TOUCHDOWN!!' : 'COMPLETE!',
        isTouchdown,
        points: scoring.total,
        catcherId: wr.id,
        breakdown: scoring,
        placementZone,
        callouts: callouts.slice(0, 2),
        throwType:
          throwTypeOverride || (this.state.ball ? this.state.ball.throwType : 'BULLET'),
        impactPoint: { x: finalX, y: impactY },
      });
    }

    _computeScore(catchY, dist, z, isTouchdown = false, yacYards = 0) {
      const yards = clamp(catchY, 0, FIELD.PLAYABLE_DEPTH);
      const baseDistPts = Math.round(yards * SCORING.POINTS_PER_YARD);
      const topLineBonus = catchY >= SCORING.TOP_LINE_THRESHOLD_Y ? SCORING.TOP_LINE_BONUS : 0;
      const distancePoints = Math.min(
        SCORING.MAX_DISTANCE_POINTS,
        baseDistPts + topLineBonus
      );

      const accuracyPoints = this._computeAccuracyScore(dist, z);
      const baseTotal = Math.min(GAME.MAX_TURN_SCORE, distancePoints + accuracyPoints);
      const windMph = this.state.wind ? this.state.wind.mph : 0;
      const windBonus = windMph * WEATHER.BONUS_PER_MPH;
      const superDefenderBonus =
        this.state.superDefender && this.state.superDefender !== 'off'
          ? SUPER_DEFENDERS.BONUS_PER_COMPLETION
          : 0;
      const tdBonus = isTouchdown ? SCORING.TOUCHDOWN_BONUS : 0;
      const total = baseTotal + windBonus + superDefenderBonus + tdBonus;

        return {
        yards,
        yacYards,
        distancePoints,
        topLineBonus: topLineBonus > 0,
        accuracyPoints,
        windBonus,
        superDefenderBonus,
        tdBonus,
        total,
      };
    }

    // =========================================================================
    // FULL GAME MODE ENGINE (v2.0)
    // =========================================================================

    startOnlineDrive(onlineCtx, snap) {
      if (!onlineCtx || !snap) return;
      if (global.QBAnalytics) {
        global.QBAnalytics.track('mode_start', { mode: 'online_1v1' });
      }
      this.state.isOnlineMatchSession = true;
      this._onlineHandoffInFlight = false;
      this.state.seasonContext = onlineCtx;
      this.state.seasonTheme = onlineCtx.theme || null;
      this._restoreFullGameFromSnapshot(snap);
    }

    startSeasonGame(seasonCtx) {
      if (!seasonCtx) return;
      this.state.isOnlineMatchSession = false;
      this._onlineHandoffInFlight = false;
      this._startingSeasonGame = true;
      this.state.seasonContext = seasonCtx;
      this.state.seasonTheme = seasonCtx.theme || null;
      const prevMode = this.selectedMode;
      const prevDiff = this.selectedDifficulty;
      const prevWeather = this.selectedWeather;
      this.selectedMode = 'full';
      this.selectedDifficulty = seasonCtx.difficulty || 'easy';
      this.selectedWeather =
        seasonCtx.weather && seasonCtx.weather.mode ? seasonCtx.weather.mode : 'off';
      this._startSession();
      this.selectedMode = prevMode;
      this.selectedDifficulty = prevDiff;
      this.selectedWeather = prevWeather;
      this._startingSeasonGame = false;
    }

    _initFullGameState() {
      const qDur =
        this.state.seasonContext && this.state.seasonContext.quarterDuration
          ? this.state.seasonContext.quarterDuration
          : FULL_GAME.QUARTER_DURATION;
      this.state.full = {
        quarter: 1,
        quarterDuration: qDur,
        clockSec: qDur,
        clockRunning: false,
        twoMinWarningDone: false,
        playerScore: 0,
        cpuScore: 0,
        playerTimeouts: FULL_GAME.TIMEOUTS_PER_HALF,
        cpuTimeouts: FULL_GAME.TIMEOUTS_PER_HALF,
        firstHalfReceiver: 'player',
        possession: 'player',
        isTwoPtAttempt: false,
        pendingAdvance: null,
        awaitingAction: null,
        cpuStartYard: FULL_GAME.KICKOFF_YARD_LINE,
        ot: {
          active: false,
          playerPossessed: false,
          cpuPossessed: false,
          playerFirstScore: 0,
          cpuFirstScore: 0,
        },
        stats: {
          playerPassYards: 0,
          playerPassTds: 0,
          playerRecYac: 0,
          playerRushYards: 0,
          playerRushAtt: 0,
          playerQbRushAtt: 0,
          playerQbRushYards: 0,
          playerQbRushTds: 0,
          playerQbFumbles: 0,
          playerRbAtt: 0,
          playerRbYards: 0,
          playerRbTds: 0,
          playerRbFumbles: 0,
          playerTds: 0,
          playerFgMade: 0,
          playerFgAtt: 0,
          playerPatMade: 0,
          playerPatAtt: 0,
          playerTwoPtMade: 0,
          playerTwoPtAtt: 0,
          playerPunts: 0,
          playerPuntYards: 0,
          cpuPlays: 0,
          cpuYards: 0,
          cpuTds: 0,
          cpuFgs: 0,
          cpuTurnovers: 0,
          cpuSacks: 0,
        },
      };
    }

    _buildFullGameSnapshot() {
      const f = this.state.full;
      return {
        difficulty: this.state.difficulty,
        weatherMode: this.state.weatherMode,
        routeLinesMode: this.state.routeLinesMode,
        coverageColorsMode: this.state.coverageColorsMode,
        superDefender: this.state.superDefender,
        runMode: this.state.runMode,
        downRunHistory: this.state.downRunHistory
          ? {
              1: (this.state.downRunHistory[1] || []).slice(-6),
              2: (this.state.downRunHistory[2] || []).slice(-6),
              3: (this.state.downRunHistory[3] || []).slice(-6),
              4: (this.state.downRunHistory[4] || []).slice(-6),
            }
          : { 1: [], 2: [], 3: [], 4: [] },
        wind: { ...this.state.wind },
        yardLine: this.state.yardLine,
        down: this.state.down,
        yardsToGo: this.state.yardsToGo,
        qbX: this.qb.x,
        turn: this.state.turn,
        audiblesRemaining: this.state.audiblesRemaining,
        turnScores: this.state.turnScores.slice(-200),
        quarter: f.quarter,
        quarterDuration: f.quarterDuration || FULL_GAME.QUARTER_DURATION,
        clockSec: f.clockSec,
        clockRunning: f.clockRunning,
        twoMinWarningDone: f.twoMinWarningDone,
        playerScore: f.playerScore,
        cpuScore: f.cpuScore,
        playerTimeouts: f.playerTimeouts,
        cpuTimeouts: f.cpuTimeouts,
        firstHalfReceiver: f.firstHalfReceiver,
        possession: f.possession,
        isTwoPtAttempt: f.isTwoPtAttempt,
        pendingAdvance: f.pendingAdvance ? { ...f.pendingAdvance } : null,
        awaitingAction: f.awaitingAction,
        cpuStartYard: f.cpuStartYard,
        ot: { ...f.ot },
        stats: { ...f.stats },
      };
    }

    _saveFullGame() {
      if (this.state.mode !== 'full' || !this.state.full) return;
      if (this.state.phase === 'GAME_OVER' || this.state.phase === 'MENU') return;
      const snap = this._buildFullGameSnapshot();
      if (this.state.seasonContext) {
        if (typeof this.state.seasonContext.onSaveProgress === 'function') {
          this.state.seasonContext.onSaveProgress(snap);
        }
        return;
      }
      if (!global.QBFullGame) return;
      global.QBFullGame.FullGameStorage.save(snap);
    }

    resumeSeasonGame(seasonCtx, snap) {
      if (!seasonCtx || !snap) return;
      this.state.isOnlineMatchSession = false;
      this._onlineHandoffInFlight = false;
      this.state.seasonContext = seasonCtx;
      this.state.seasonTheme = seasonCtx.theme || null;
      this._restoreFullGameFromSnapshot(snap);
    }

    _resumeSavedFullGame() {
      if (!global.QBFullGame) return;
      const snap = global.QBFullGame.FullGameStorage.load();
      if (!snap) {
        this._syncResumeBox();
        return;
      }
      this.state.seasonContext = null;
      this.state.seasonTheme = null;
      this.state.isOnlineMatchSession = false;
      this._onlineHandoffInFlight = false;
      this._restoreFullGameFromSnapshot(snap);
    }

    _restoreFullGameFromSnapshot(snap) {
      this._syncAudioStadiumContext();
      this.menuOverlayEl.classList.add('hidden');
      this.endOverlayEl.classList.add('hidden');
      if (this.pauseOverlayEl) this.pauseOverlayEl.classList.add('hidden');
      this.state.phase = 'PRE_SNAP';
      this.state.paused = false;
      this._showInGameHUD();
      this.hudClockEl.classList.remove('hidden');
      this.renderer.resize();

      this.state.mode = 'full';
      this.state.difficulty = snap.difficulty || 'easy';
      this.state.weatherMode = snap.weatherMode || 'off';
      this.state.routeLinesMode = snap.routeLinesMode || 'always';
      this.state.coverageColorsMode = snap.coverageColorsMode || 'on';
      this.state.superDefender = snap.superDefender || 'off';
      this.state.runMode = 'experimental';
      this.state.downRunHistory = snap.downRunHistory
        ? {
            1: Array.isArray(snap.downRunHistory[1]) ? snap.downRunHistory[1].slice(-6) : [],
            2: Array.isArray(snap.downRunHistory[2]) ? snap.downRunHistory[2].slice(-6) : [],
            3: Array.isArray(snap.downRunHistory[3]) ? snap.downRunHistory[3].slice(-6) : [],
            4: Array.isArray(snap.downRunHistory[4]) ? snap.downRunHistory[4].slice(-6) : [],
          }
        : { 1: [], 2: [], 3: [], 4: [] };
      this.state.wind = snap.wind ? { ...snap.wind } : { mode: 'off', angle: 0, baseMph: 0, mph: 0, ax: 0, ay: 0 };
      this.state.yardLine = snap.yardLine ?? FULL_GAME.KICKOFF_YARD_LINE;
      this.state.down = snap.down ?? 1;
      this.state.yardsToGo = snap.yardsToGo ?? 10;
      this.qb.x = snap.qbX ?? DEFAULT_QB.x;
      this.qb.y = DEFAULT_QB.y;
      this.state.turn = snap.turn ?? 1;
      this.state.audiblesRemaining = snap.audiblesRemaining ?? FULL_GAME.AUDIBLES_PER_PLAY;
      this.state.turnScores = Array.isArray(snap.turnScores) ? snap.turnScores : [];
      this.state.score = snap.playerScore || 0;
      this.state.hurryUp = null;
      this.state.pendingDrillAdvance = null;

      this._initFullGameState();
      const f = this.state.full;
      f.quarter = snap.quarter ?? 1;
      f.quarterDuration = snap.quarterDuration ?? f.quarterDuration;
      f.clockSec = snap.clockSec ?? f.quarterDuration;
      f.clockRunning = Boolean(snap.clockRunning);
      f.twoMinWarningDone = Boolean(snap.twoMinWarningDone);
      f.playerScore = snap.playerScore ?? 0;
      f.cpuScore = snap.cpuScore ?? 0;
      f.playerTimeouts = snap.playerTimeouts ?? FULL_GAME.TIMEOUTS_PER_HALF;
      f.cpuTimeouts = snap.cpuTimeouts ?? FULL_GAME.TIMEOUTS_PER_HALF;
      f.firstHalfReceiver = snap.firstHalfReceiver || 'player';
      f.possession = snap.possession || 'player';
      f.isTwoPtAttempt = Boolean(snap.isTwoPtAttempt);
      f.pendingAdvance = snap.pendingAdvance ? { ...snap.pendingAdvance } : null;
      f.awaitingAction = snap.awaitingAction || null;
      f.cpuStartYard = snap.cpuStartYard ?? FULL_GAME.KICKOFF_YARD_LINE;
      if (snap.ot) f.ot = { ...f.ot, ...snap.ot };
      if (snap.stats) f.stats = { ...f.stats, ...snap.stats };

      this._updateHUD();
      if (f.pendingAdvance) {
        this._advanceFullAfterResult();
      } else if (f.awaitingAction === 'pat_choice') {
        this._showFullPatModal();
      } else if (f.awaitingAction === 'kickoff_choice') {
        this._showPlayerKickoffModal();
      } else if (f.awaitingAction === 'cpu_drive' || f.possession === 'cpu') {
        this._startCpuDrive(f.cpuStartYard);
      } else if (this._isTwoMinWarningPending()) {
        this._showTwoMinWarningModal(() => {
          this._enterFullPreSnapOr4thDown();
        });
      } else if (f.awaitingAction === '4th_down' || (this.state.down === 4 && !f.isTwoPtAttempt)) {
        this._setupTurn(false);
        this._showFull4thDownModal();
      } else {
        this._setupTurn(false);
      }
    }

    _isTwoMinWarningPending() {
      const f = this.state.full;
      return Boolean(
        f &&
        (f.quarter === 2 || f.quarter === 4) &&
        !f.twoMinWarningDone &&
        f.clockSec <= FULL_GAME.TWO_MIN_WARNING &&
        f.clockSec > 0
      );
    }

    _showTwoMinWarningModal(onContinue, descOverride = null) {
      const f = this.state.full;
      if (!f) {
        if (typeof onContinue === 'function') onContinue();
        return;
      }
      f.twoMinWarningDone = true;
      f.clockRunning = false;
      this._updateDrillClockHUD();
      if (this.audio && typeof this.audio.playWhistle === 'function') {
        this.audio.playWhistle('double', 0);
      }
      if (this.audio && typeof this.audio.announceClip === 'function') {
        this.audio.announceClip('two_min_warning', { delayMs: 360, emphatic: false });
      }
      const clkStr = formatClock(f.clockSec);
      this._showDecisionModal({
        kicker: `Q${f.quarter} • ${clkStr}`,
        title: 'TWO-MINUTE WARNING',
        desc:
          descOverride ||
          `Clock stopped at ${clkStr}. Hurry-up clock rules are now active!`,
        buttons: [
          {
            label: 'CONTINUE',
            primary: true,
            onClick: () => {
              this._hideDecisionModal();
              if (typeof onContinue === 'function') onContinue();
            },
          },
        ],
      });
    }

    _isFullHurryUpWindow() {
      const f = this.state.full;
      if (!f) return false;
      return (
        (f.quarter === 2 || f.quarter === 4 || f.quarter >= 5) &&
        f.clockSec <= FULL_GAME.TWO_MIN_WARNING
      );
    }

    _isFourMinuteRunMode() {
      const f = this.state.full;
      if (this.state.mode !== 'full' || !f) return false;
      return (
        f.quarter === 4 &&
        f.clockSec <= FULL_GAME.TWO_MIN_WARNING &&
        f.playerScore > f.cpuScore
      );
    }

    _isTwoMinPassDrillActive() {
      if (this.state.mode === 'drill') return true;
      return (
        this.state.mode === 'full' &&
        this._isFullHurryUpWindow() &&
        !this._isFourMinuteRunMode()
      );
    }

    _flipQuarterWind() {
      const w = this.state.wind;
      if (!w || w.mode === 'off') return;
      w.angle = (w.angle + Math.PI) % (Math.PI * 2);
      const accel = w.mph * WEATHER.ACCEL_PER_MPH;
      w.ax = Math.cos(w.angle) * accel;
      w.ay = Math.sin(w.angle) * accel;
    }

    _showDecisionModal({
      kicker = 'FULL GAME',
      title = '',
      desc = '',
      buttons = [],
      lockoutMs = 420,
    }) {
      if (!this.decisionOverlayEl) return;
      if (this._decisionLockoutTimer) {
        clearTimeout(this._decisionLockoutTimer);
        this._decisionLockoutTimer = null;
      }
      const openedAt = performance.now();
      const LOCKOUT_MS = lockoutMs;
      if (this.decisionKickerEl) this.decisionKickerEl.textContent = kicker;
      if (this.decisionTitleEl) this.decisionTitleEl.textContent = title;
      if (this.decisionDescEl) this.decisionDescEl.textContent = desc;
      const createdBtns = [];
      if (this.decisionActionsEl) {
        this.decisionActionsEl.innerHTML = '';
        for (const b of buttons) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = b.primary ? 'primary-btn' : 'secondary-btn';
          btn.textContent = b.label;
          btn.disabled = true;
          btn.addEventListener('click', () => {
            if (performance.now() - openedAt < LOCKOUT_MS) return;
            if (typeof b.onClick === 'function') b.onClick();
          });
          this.decisionActionsEl.appendChild(btn);
          createdBtns.push(btn);
        }
      }
      this.decisionOverlayEl.classList.remove('hidden');
      this._decisionLockoutTimer = setTimeout(() => {
        this._decisionLockoutTimer = null;
        for (const btn of createdBtns) {
          btn.disabled = false;
        }
      }, LOCKOUT_MS);
    }

    _hideDecisionModal() {
      if (this.decisionOverlayEl) this.decisionOverlayEl.classList.add('hidden');
    }

    _startFullCoinToss(isOt = false) {
      const playerWon = Math.random() < 0.5;
      const kicker = isOt ? 'OVERTIME COIN TOSS' : 'PREGAME COIN TOSS';
      if (playerWon) {
        this._showDecisionModal({
          kicker,
          title: 'YOU WON THE TOSS!',
          desc: isOt
            ? 'NFL Overtime rules: both teams are guaranteed a possession, then sudden death.'
            : 'Choose whether to receive the opening kickoff or defer to the 2nd half.',
          buttons: [
            {
              label: 'RECEIVE KICKOFF',
              primary: true,
              onClick: () => {
                this._hideDecisionModal();
                if (!isOt) this.state.full.firstHalfReceiver = 'player';
                this._startPlayerFullDrive(FULL_GAME.KICKOFF_YARD_LINE);
              },
            },
            {
              label: isOt ? 'KICK OFF (DEFENSE FIRST)' : 'DEFER TO 2ND HALF',
              primary: false,
              onClick: () => {
                this._hideDecisionModal();
                if (!isOt) this.state.full.firstHalfReceiver = 'cpu';
                this._showPlayerKickoffModal();
              },
            },
          ],
        });
      } else {
        const cpuReceives = isOt ? Math.random() < 0.5 : Math.random() < 0.35;
        this._showDecisionModal({
          kicker,
          title: 'CPU WON THE TOSS',
          desc: cpuReceives
            ? 'CPU elected to RECEIVE the kickoff.'
            : isOt
            ? 'CPU elected to KICK OFF — you get the ball first!'
            : 'CPU elected to DEFER to the 2nd half — you receive the opening kickoff!',
          buttons: [
            {
              label: cpuReceives ? 'WATCH CPU DRIVE' : 'TAKE THE FIELD',
              primary: true,
              onClick: () => {
                this._hideDecisionModal();
                if (!isOt) {
                  this.state.full.firstHalfReceiver = cpuReceives ? 'cpu' : 'player';
                }
                if (cpuReceives) {
                  this._showPlayerKickoffModal();
                } else {
                  this._startPlayerFullDrive(FULL_GAME.KICKOFF_YARD_LINE);
                }
              },
            },
          ],
        });
      }
    }

    _startPlayerFullDrive(startYardLine) {
      const f = this.state.full;
      f.possession = 'player';
      f.isTwoPtAttempt = false;
      f.awaitingAction = null;
      f.clockRunning = false;
      this.state.yardLine = clamp(Math.round(startYardLine), 1, 99);
      this.state.down = 1;
      this.state.yardsToGo = Math.min(10, 100 - this.state.yardLine);
      this.state.audiblesRemaining = FULL_GAME.AUDIBLES_PER_PLAY;
      this.state.shortPassStreak = 0;
      this.state.runStreak = 0;
      this.state.downRunHistory = { 1: [], 2: [], 3: [], 4: [] };
      this.state.recentPlayTendencies = [];
      this.qb.x = DEFAULT_QB.x;
      this.qb.y = DEFAULT_QB.y;
      this._setupTurn(false);
      this._saveFullGame();
      if (this._shouldOpenPlayCall()) {
        this._openPlayCallModal();
      }
    }

    _enterFullPreSnapOr4thDown() {
      const f = this.state.full;
      if (this.state.down === 4 && !f.isTwoPtAttempt) {
        f.awaitingAction = '4th_down';
        this._setupTurn(false);
        this._saveFullGame();
        this._showFull4thDownModal();
      } else {
        f.awaitingAction = null;
        this._setupTurn(false);
        this._saveFullGame();
        if (this._shouldOpenPlayCall()) {
          this._openPlayCallModal();
        }
      }
    }

    _showFull4thDownModal() {
      const f = this.state.full;
      const fgDist = 100 - this.state.yardLine + FULL_GAME.FG_SNAP_HOLD_YDS;
      const inFgRange = fgDist <= FULL_GAME.MAX_FG_RANGE_YDS;
      const spot = formatYardLine(this.state.yardLine);
      const dd = formatDownDistance(this.state.down, this.state.yardsToGo, this.state.yardLine);
      const windNote =
        this.state.wind && this.state.wind.mph > 0
          ? ` • Wind ${Math.round(this.state.wind.mph)} mph`
          : '';

      const buttons = [
        {
          label: `GO FOR IT (${dd})`,
          primary: true,
          onClick: () => {
            f.awaitingAction = null;
            this._hideDecisionModal();
            this._saveFullGame();
            if (this._shouldOpenPlayCall()) {
              this._openPlayCallModal();
            }
          },
        },
      ];
      if (inFgRange) {
        buttons.push({
          label: `FIELD GOAL (${fgDist} YDS • +3 PTS)`,
          primary: false,
          onClick: () => {
            f.awaitingAction = null;
            this._hideDecisionModal();
            this._triggerFullKickFg();
          },
        });
      }
      buttons.push({
        label: 'PUNT',
        primary: false,
        onClick: () => {
          f.awaitingAction = null;
          this._hideDecisionModal();
          this._triggerFullPunt();
        },
      });

      this._showDecisionModal({
        kicker: `${f.quarter <= 4 ? `Q${f.quarter}` : 'OT'} ${formatClock(f.clockSec)}  •  YOU ${f.playerScore} – ${f.cpuScore} CPU`,
        title: `${dd} AT ${spot}`,
        desc: `Choose your 4th down play.${windNote}`,
        buttons,
      });
    }

    _showFullPatModal() {
      const f = this.state.full;
      f.clockRunning = false;
      if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
      f.awaitingAction = 'pat_choice';
      this._saveFullGame();
      this._showDecisionModal({
        kicker: `TOUCHDOWN!  •  YOU ${f.playerScore} – ${f.cpuScore} CPU`,
        title: 'POINT AFTER TOUCHDOWN',
        desc: 'Kick the 33-yard NFL extra point for +1, or run one goal-line pass play from the 2-yard line for +2.',
        buttons: [
          {
            label: `EXTRA POINT (${FULL_GAME.PAT_DISTANCE_YDS} YD KICK • +1)`,
            primary: true,
            onClick: () => {
              f.awaitingAction = null;
              this._hideDecisionModal();
              this._launchFullPatKick();
            },
          },
          {
            label: '2-POINT CONVERSION (OPP 2 • +2)',
            primary: false,
            onClick: () => {
              f.awaitingAction = null;
              this._hideDecisionModal();
              f.isTwoPtAttempt = true;
              f.clockRunning = false;
              this.state.yardLine = FULL_GAME.TWO_PT_YARD_LINE;
              this.state.down = 1;
              this.state.yardsToGo = 2;
              this.qb.x = DEFAULT_QB.x;
              this.qb.y = DEFAULT_QB.y;
              this._setupTurn(false);
              this._saveFullGame();
              if (this._shouldOpenPlayCall()) {
                this._openPlayCallModal();
              }
            },
          },
        ],
      });
    }

    _launchFullPatKick() {
      if (this.fgMinigame && this.fgMinigame.isActive()) return;
      const f = this.state.full;
      f.clockRunning = false;
      if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
      this._closePlayCallModal();
      f.stats.playerPatAtt += 1;
      if (!this.fgMinigame) {
        f.playerScore += 1;
        f.stats.playerPatMade += 1;
        this._afterPlayerScoringDrive(7, true);
        return;
      }
      this.fgMinigame.openSingleKick({
        kind: 'pat',
        kickYards: FULL_GAME.PAT_DISTANCE_YDS,
        yardLine: 85,
        wind: this.state.wind,
        gameStats: {
          fgMade: f.stats.playerFgMade,
          fgAtt: f.stats.playerFgAtt,
          patMade: f.stats.playerPatMade,
          patAtt: Math.max(0, f.stats.playerPatAtt - 1),
          punts: f.stats.playerPunts,
        },
        onComplete: (res) => {
          const good = Boolean(res && res.good);
          if (good) {
            f.playerScore += 1;
            f.stats.playerPatMade += 1;
          }
          this._emitOnlineSpecialPlay({
            type: 'XP',
            good,
            kickYards: FULL_GAME.PAT_DISTANCE_YDS,
            yards: 0,
            downDist: 'PAT',
            startYardLine: 85,
            endYardLine: 100,
            label: good ? 'EXTRA POINT GOOD!' : 'EXTRA POINT NO GOOD!',
          });
          this._updateHUD();
          this._afterPlayerScoringDrive(6 + (good ? 1 : 0), true);
        },
      });
    }

    _triggerFullKickFg() {
      if (this.state.mode !== 'full' || !this.state.full) return;
      if (this.fgMinigame && this.fgMinigame.isActive()) return;
      const f = this.state.full;
      const fgDist = 100 - this.state.yardLine + FULL_GAME.FG_SNAP_HOLD_YDS;
      if (fgDist > FULL_GAME.MAX_FG_RANGE_YDS) return;
      f.clockRunning = false;
      this._closePlayCallModal();
      f.stats.playerFgAtt += 1;
      const missCpuStart = Math.max(20, 100 - Math.max(7, this.state.yardLine - 7));

      if (!this.fgMinigame) {
        f.playerScore += 3;
        f.stats.playerFgMade += 1;
        this._afterPlayerScoringDrive(3, false);
        return;
      }
      this.fgMinigame.openSingleKick({
        kind: 'fg',
        kickYards: fgDist,
        yardLine: this.state.yardLine,
        wind: this.state.wind,
        gameStats: {
          fgMade: f.stats.playerFgMade,
          fgAtt: Math.max(0, f.stats.playerFgAtt - 1),
          patMade: f.stats.playerPatMade,
          patAtt: f.stats.playerPatAtt,
          punts: f.stats.playerPunts,
        },
        onComplete: (res) => {
          // Burn ~5s for the FG snap/flight
          f.clockSec = Math.max(0, f.clockSec - 5);
          const good = Boolean(res && res.good);
          if (good) {
            f.playerScore += 3;
            f.stats.playerFgMade += 1;
          }
          this._emitOnlineSpecialPlay({
            type: 'FG',
            good,
            kickYards: Math.round(fgDist),
            yards: 0,
            downDist: `${this.state.down}TH & ${this.state.yardsToGo}`,
            startYardLine: Math.round(this.state.yardLine || 70),
            endYardLine: 100,
            label: good ? `${Math.round(fgDist)}-YD FG GOOD!` : `${Math.round(fgDist)}-YD FG NO GOOD!`,
          });
          if (good) {
            this._updateHUD();
            this._afterPlayerScoringDrive(3, false);
          } else {
            this._updateHUD();
            if (f.clockSec <= 0) {
              this._handleFullQuarterExpired({
                team: 'cpu',
                startYard: missCpuStart,
                reason: `CPU takes over at ${formatYardLine(missCpuStart)} after the missed FG`,
              });
              return;
            }
            if (this._checkFullOtAfterPlayerEmpty()) return;
            if (this._isTwoMinWarningPending()) {
              this._showTwoMinWarningModal(() => {
                this._startCpuDrive(missCpuStart);
              });
              return;
            }
            this._startCpuDrive(missCpuStart);
          }
        },
      });
    }

    _triggerFullPunt(yardLineOverride = null) {
      if (this.state.mode !== 'full' || !this.state.full) return;
      if (this.fgMinigame && this.fgMinigame.isActive()) return;
      const f = this.state.full;
      const puntFromYard = yardLineOverride !== null ? yardLineOverride : this.state.yardLine;
      f.clockRunning = false;
      this._closePlayCallModal();
      if (!this.fgMinigame) {
        this._startCpuDrive(20);
        return;
      }
      this.fgMinigame.openSingleKick({
        kind: 'punt',
        yardLine: puntFromYard,
        wind: this.state.wind,
        onComplete: (res) => {
          f.clockSec = Math.max(0, f.clockSec - 6);
          f.stats.playerPunts += 1;
          const puntYds = res ? Math.round(res.puntYards || 40) : 40;
          f.stats.playerPuntYards += puntYds;
          const oppStart = res && res.cpuStartYard ? res.cpuStartYard : 20;
          this._emitOnlineSpecialPlay({
            type: 'PUNT',
            good: true,
            touchback: Boolean(res && res.touchback),
            yards: puntYds,
            downDist: '4TH DOWN',
            startYardLine: Math.round(puntFromYard),
            endYardLine: clamp(100 - oppStart, 1, 100),
            label: res && res.touchback ? `PUNT ${puntYds} YDS (TOUCHBACK)` : `PUNT ${puntYds} YDS`,
          });
          this._updateHUD();
          if (f.clockSec <= 0) {
            this._handleFullQuarterExpired({
              team: 'cpu',
              startYard: oppStart,
              reason: `Opponent takes over at ${formatYardLine(oppStart)} after the punt`,
            });
            return;
          }
          if (yardLineOverride === null && this._checkFullOtAfterPlayerEmpty()) return;
          if (this._isTwoMinWarningPending()) {
            this._showTwoMinWarningModal(() => {
              this._startCpuDrive(oppStart);
            });
            return;
          }
          this._startCpuDrive(oppStart);
        },
      });
    }

    _emitOnlineSpecialPlay(payload) {
      if (
        !this.state.seasonContext ||
        typeof this.state.seasonContext.onPlayComplete !== 'function'
      ) {
        return;
      }
      const f = this.state.full;
      const lastPlay = {
        ...payload,
        playName: payload.type,
        qb: { x: FIELD.WIDTH / 2, y: -5.5 },
        impactPoint: null,
        callouts: [],
        ballPath: [],
        runPath: [],
        receivers: [],
        defenders: [],
        quarter: f ? f.quarter : 1,
        clockSec: f ? Math.round(f.clockSec) : 0,
        playerScore: f ? f.playerScore : 0,
        cpuScore: f ? f.cpuScore : 0,
      };
      try {
        this.state.seasonContext.onPlayComplete(lastPlay, this._buildFullGameSnapshot());
      } catch (_e) {
        // Ignore async sync errors
      }
    }

    _triggerFullSpike() {
      if (this.state.mode !== 'full' || !this.state.full || this.state.phase !== 'PRE_SNAP') return;
      const f = this.state.full;
      if (this.state.down >= 4 || f.isTwoPtAttempt) return;
      f.clockSec = Math.max(0, f.clockSec - 3);
      f.clockRunning = false;
      this.state.down += 1;
      this.audio.playIncomplete();
      if (f.clockSec <= 0) {
        this._handleFullQuarterExpired();
        return;
      }
      if (this._isTwoMinWarningPending()) {
        this._showTwoMinWarningModal(() => {
          this._enterFullPreSnapOr4thDown();
        });
        return;
      }
      this._enterFullPreSnapOr4thDown();
    }

    _shouldCpuCallTimeout(isKneel = false) {
      const f = this.state.full;
      if (!f || f.cpuTimeouts <= 0) return false;
      // Never call timeout if the clock has expired or is already stopping for the 2-minute warning
      if (f.clockSec <= 0) return false;
      if (
        (f.quarter === 2 || f.quarter === 4) &&
        !f.twoMinWarningDone &&
        f.clockSec <= FULL_GAME.TWO_MIN_WARNING
      ) {
        return false;
      }
      // On defense, CPU only calls timeouts in Q4 when losing to stop the player from bleeding the clock
      return (
        f.quarter === 4 &&
        f.cpuScore < f.playerScore &&
        f.playerScore - f.cpuScore <= 16 &&
        f.clockSec <= (isKneel ? 180 : 145)
      );
    }

    _triggerFullKneel() {
      if (this.state.mode !== 'full' || !this.state.full || this.state.phase !== 'PRE_SNAP') return;
      const f = this.state.full;
      if (f.isTwoPtAttempt) return;
      const prevYard = this.state.yardLine;
      this.state.yardLine = Math.max(1, this.state.yardLine - FULL_GAME.KNEEL_YARD_LOSS);
      const kneelDelta = this.state.yardLine - prevYard;
      f.stats.playerRushAtt = (f.stats.playerRushAtt || 0) + 1;
      f.stats.playerRushYards = (f.stats.playerRushYards || 0) + kneelDelta;
      f.stats.playerQbRushAtt = (f.stats.playerQbRushAtt || 0) + 1;
      f.stats.playerQbRushYards = (f.stats.playerQbRushYards || 0) + kneelDelta;
      this.state.yardsToGo += FULL_GAME.KNEEL_YARD_LOSS;
      this.state.down += 1;

      // A QB kneel always burns ~3 seconds of live play time even if a timeout is called
      f.playClockBurned = 0;
      const KNEEL_LIVE_SEC = 3;
      const hitWarningOnSnap = this._applyFullClockRunoff(KNEEL_LIVE_SEC);
      this._updateHUD();

      // If the kneel itself drains the clock to 0:00, the quarter/game ends immediately (even with timeouts left)
      if (f.clockSec <= 0) {
        f.clockRunning = false;
        this._handleFullQuarterExpired();
        return;
      }

      if (hitWarningOnSnap) {
        f.clockRunning = false;
        if (this.audio && typeof this.audio.playWhistle === 'function') {
          this.audio.playWhistle('double', 0);
        }
        if (this.audio && typeof this.audio.announceClip === 'function') {
          this.audio.announceClip('two_min_warning', { delayMs: 360, emphatic: false });
        }
        this._showDecisionModal({
          kicker: `Q${f.quarter} • 2:00`,
          title: 'TWO-MINUTE WARNING',
          desc: 'QB kneels (-1 yd). Clock stops cleanly at 2:00!',
          buttons: [
            {
              label: 'CONTINUE',
              primary: true,
              onClick: () => {
                this._hideDecisionModal();
                if (this.state.down > 4) {
                  if (this._checkFullOtAfterPlayerEmpty()) return;
                  this._startCpuDrive(Math.max(1, 100 - this.state.yardLine));
                } else {
                  this._enterFullPreSnapOr4thDown();
                }
              },
            },
          ],
        });
        return;
      }

      // CPU calls timeout to stop the kneel clock burn if it has timeouts left (not on 4th-down turnover on downs)
      if (this.state.down <= 4 && this._shouldCpuCallTimeout(true)) {
        f.cpuTimeouts -= 1;
        f.clockRunning = false;
        this._updateHUD();
        this._showDecisionModal({
          kicker: `Q${f.quarter} ${formatClock(f.clockSec)}  •  CPU TIMEOUT`,
          title: 'CPU CALLS TIMEOUT!',
          desc: `QB kneels (-1 yd, -${KNEEL_LIVE_SEC}s), and CPU immediately calls timeout (${f.cpuTimeouts} left) to stop the clock!`,
          buttons: [
            {
              label: 'CONTINUE',
              primary: true,
              onClick: () => {
                this._hideDecisionModal();
                if (f.clockSec <= 0) {
                  this._handleFullQuarterExpired();
                  return;
                }
                if (this.state.down > 4) {
                  if (this._checkFullOtAfterPlayerEmpty()) return;
                  this._startCpuDrive(Math.max(1, 100 - this.state.yardLine));
                } else {
                  this._enterFullPreSnapOr4thDown();
                }
              },
            },
          ],
        });
        return;
      }

      f.clockRunning = true;

      const remainingKneelRunoff = Math.max(0, FULL_GAME.KNEEL_RUNOFF_SEC - KNEEL_LIVE_SEC);
      const hitWarning = this._applyFullClockRunoff(remainingKneelRunoff);
      this._updateHUD();

      if (f.clockSec <= 0) {
        this._handleFullQuarterExpired();
        return;
      }
      if (hitWarning) {
        if (this.audio && typeof this.audio.playWhistle === 'function') {
          this.audio.playWhistle('double', 0);
        }
        if (this.audio && typeof this.audio.announceClip === 'function') {
          this.audio.announceClip('two_min_warning', { delayMs: 360, emphatic: false });
        }
        this._showDecisionModal({
          kicker: `Q${f.quarter} • 2:00`,
          title: 'TWO-MINUTE WARNING',
          desc: 'QB kneels (-1 yd). Clock stops cleanly at 2:00!',
          buttons: [
            {
              label: 'CONTINUE',
              primary: true,
              onClick: () => {
                this._hideDecisionModal();
                if (this.state.down > 4) {
                  if (this._checkFullOtAfterPlayerEmpty()) return;
                  this._startCpuDrive(Math.max(1, 100 - this.state.yardLine));
                } else {
                  this._enterFullPreSnapOr4thDown();
                }
              },
            },
          ],
        });
        return;
      }
      if (this.state.down > 4) {
        if (this._checkFullOtAfterPlayerEmpty()) return;
        this._startCpuDrive(Math.max(1, 100 - this.state.yardLine));
      } else {
        this._enterFullPreSnapOr4thDown();
      }
    }

    _triggerFullTimeout() {
      if (this.state.mode !== 'full' || !this.state.full || this.state.phase !== 'TURN_RESULT') return;
      const f = this.state.full;
      const adv = f.pendingAdvance;
      if (f.clockSec <= 0) {
        if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
        this._handleFullQuarterExpired();
        return;
      }
      if (!adv || !adv.clockRunningAfter || f.playerTimeouts <= 0) return;
      f.playerTimeouts -= 1;
      f.clockRunning = false;
      if (this.audio && typeof this.audio.playWhistle === 'function') {
        this.audio.playWhistle('double', 0);
      }
      if (this.audio && typeof this.audio.announceClip === 'function') {
        this.audio.announceClip('timeout', { delayMs: 340, emphatic: false });
      }
      adv.clockRunningAfter = false;
      adv.needsHurryUp = false;
      adv.needsRunoff = false;
      if (this.state.lastResult) {
        this.state.lastResult.needsHurryUp = false;
        this.state.lastResult.clockNote = `TIMEOUT CALLED (${f.playerTimeouts} LEFT)`;
      }
      if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
      this.audio.playAudible();
      this._updateHUD();
    }

    _triggerFullRunClock() {
      const f = this.state.full;
      if (
        this.state.mode !== 'full' ||
        !f ||
        this.state.phase !== 'TURN_RESULT' ||
        !f.pendingAdvance ||
        f.pendingAdvance.type !== 'next_play' ||
        !f.pendingAdvance.needsHurryUp
      ) {
        return;
      }

      if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
      const adv = f.pendingAdvance;

      // More than 30s left -> apply the standard 30s runoff & go straight to the line (skip hurry-up)
      if (f.clockSec > FULL_GAME.CLOCK_RUNOFF_SEC) {
        adv.needsHurryUp = false;
        adv.needsRunoff = true;
        this.audio.playTick(false);
        this._advanceFullAfterResult();
        return;
      }

      // Less than (or equal to) 30s left:
      // If user is losing or tied, let them snap with 0:04 remaining or end the quarter!
      if (f.playerScore <= f.cpuScore) {
        const qLbl = f.quarter <= 4 ? `Q${f.quarter}` : 'OT';
        const snapSec = Math.max(1, Math.min(4, Math.floor(f.clockSec)));
        this._showDecisionModal({
          kicker: `${qLbl}  •  ${formatClock(f.clockSec)} LEFT`,
          title: 'RUN OUT THE CLOCK',
          desc: `Less than ${FULL_GAME.CLOCK_RUNOFF_SEC}s left! Start your next play with 0:0${snapSec} remaining, or let the quarter end?`,
          lockoutMs: 120,
          buttons: [
            {
              label: `SNAP WITH 0:0${snapSec} LEFT`,
              primary: true,
              onClick: () => {
                this._hideDecisionModal();
                f.clockSec = snapSec;
                f.clockRunning = true;
                adv.needsHurryUp = false;
                adv.needsRunoff = false;
                this._advanceFullAfterResult();
              },
            },
            {
              label: 'END QUARTER',
              primary: false,
              onClick: () => {
                this._hideDecisionModal();
                f.clockSec = 0;
                f.clockRunning = false;
                f.pendingAdvance = null;
                this._updateDrillClockHUD();
                this._handleFullQuarterExpired();
              },
            },
          ],
        });
        return;
      }

      // User is winning with <= 30s left -> run clock out to 0:00 and end quarter/game!
      f.clockSec = 0;
      f.clockRunning = false;
      f.pendingAdvance = null;
      this._updateDrillClockHUD();
      this._handleFullQuarterExpired();
    }

    _applyFullClockRunoff(sec) {
      const f = this.state.full;
      const maxPlayClk = FULL_GAME.PLAY_CLOCK_MAX_SEC || 40.0;
      const alreadyBurned = f.playClockBurned || 0;
      const allowed = Math.max(0, maxPlayClk - alreadyBurned);
      const clampedSec = Math.min(Math.max(0, sec), allowed);
      const prev = f.clockSec;
      const next = Math.max(0, prev - clampedSec);
      f.playClockBurned = alreadyBurned + (prev - next);
      if (
        (f.quarter === 2 || f.quarter === 4) &&
        !f.twoMinWarningDone &&
        next <= FULL_GAME.TWO_MIN_WARNING
      ) {
        f.twoMinWarningDone = true;
        f.clockSec = prev > FULL_GAME.TWO_MIN_WARNING ? FULL_GAME.TWO_MIN_WARNING : prev;
        f.clockRunning = false;
        return true; // Hit 2-minute warning!
      }
      f.clockSec = next;
      return false;
    }

    _resolveFullTurn(result) {
      const f = this.state.full;
      if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');

      // 2-Point Conversion resolution
      if (f.isTwoPtAttempt) {
        f.stats.playerTwoPtAtt += 1;
        f.clockRunning = false;
        const good =
          (result.type === 'COMPLETE' || result.type === 'RUN') && result.isTouchdown;
        if (good) {
          f.playerScore += 2;
          f.stats.playerTwoPtMade += 1;
          result.label = '2-PT CONVERSION GOOD!';
          result.fullHeadlineSub = '+2 PTS';
          result.isTwoPtGood = true;
        } else {
          result.label = '2-PT CONVERSION FAILED';
          result.fullHeadlineSub = 'NO GOOD';
        }
        result.fullPrompt = 'KICKOFF TO CPU';
        f.pendingAdvance = { type: 'after_two_pt', good };
        return;
      }

      const twoMinPending = this._isTwoMinWarningPending();
      const inHurryWindow = this._isFullHurryUpWindow();

      if (result.type === 'COMPLETE' || result.type === 'RUN') {
        const rawYards = result.breakdown ? result.breakdown.yards : 0;
        const isRun = result.type === 'RUN';
        const maxYardsToGoal = GAME.DRILL_GOAL_LINE_YARD - this.state.yardLine;
        const rawGained = isRun ? Math.round(rawYards) : Math.max(0, Math.round(rawYards));
        const gained = Math.min(rawGained, maxYardsToGoal);
        const statYards = isRun ? Math.max(-this.state.yardLine, gained) : gained;
        if (isRun) {
          f.stats.playerRushYards = (f.stats.playerRushYards || 0) + statYards;
          f.stats.playerRushAtt = (f.stats.playerRushAtt || 0) + 1;
          if (result.isScramble) {
            f.stats.playerQbRushAtt = (f.stats.playerQbRushAtt || 0) + 1;
            f.stats.playerQbRushYards = (f.stats.playerQbRushYards || 0) + statYards;
          } else {
            f.stats.playerRbAtt = (f.stats.playerRbAtt || 0) + 1;
            f.stats.playerRbYards = (f.stats.playerRbYards || 0) + statYards;
          }
        } else {
          f.stats.playerPassYards += statYards;
          const yacYds = result.breakdown && result.breakdown.yacYards ? Math.round(result.breakdown.yacYards) : 0;
          f.stats.playerRecYac = (f.stats.playerRecYac || 0) + Math.max(0, yacYds);
        }

        // Safety on a run tackled in own end zone!
        if (isRun && this.state.yardLine + gained <= 0) {
          f.cpuScore += 2;
          f.clockRunning = false;
          if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
          result.label = 'SAFETY!!';
          result.fullHeadlineSub = 'CPU +2 PTS';
          result.clockNote = 'TACKLED IN OWN END ZONE — FREE KICK PUNT FROM OWN 20';
          result.fullPrompt = 'PUNT FROM OWN 20';
          f.pendingAdvance = { type: 'safety' };
          return;
        }

        if (result.isTouchdown || this.state.yardLine + gained >= GAME.DRILL_GOAL_LINE_YARD) {
          result.isTouchdown = true;
          f.playerScore += 6;
          f.stats.playerTds += 1;
          if (isRun) {
            if (result.isScramble) {
              f.stats.playerQbRushTds = (f.stats.playerQbRushTds || 0) + 1;
            } else {
              f.stats.playerRbTds = (f.stats.playerRbTds || 0) + 1;
            }
          } else {
            f.stats.playerPassTds = (f.stats.playerPassTds || 0) + 1;
          }
          f.clockRunning = false;
          if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
          result.clockNote = 'CLOCK STOPPED — TOUCHDOWN!';
          result.fullPrompt = 'EXTRA POINT / 2-PT';
          f.pendingAdvance = { type: 'touchdown' };
          return;
        }

        const cx = result.impactPoint ? result.impactPoint.x : FIELD.WIDTH / 2;
        const nearSideline =
          Boolean(result.outOfBounds) ||
          cx <= GAME.SIDELINE_CLOCK_STOP_YDS ||
          cx >= FIELD.WIDTH - GAME.SIDELINE_CLOCK_STOP_YDS;
        const nextYardLine = clamp(this.state.yardLine + gained, 1, 99);
        const actualGain = nextYardLine - this.state.yardLine;
        const nextQbX = clamp(cx, FIELD.HASH_LEFT, FIELD.HASH_RIGHT);
        const gotFirstDown = actualGain >= this.state.yardsToGo;
        let nextDown = gotFirstDown ? 1 : this.state.down + 1;
        let nextYardsToGo = gotFirstDown
          ? Math.min(10, 100 - nextYardLine)
          : Math.max(1, this.state.yardsToGo - actualGain);

        if (gotFirstDown) {
          result.callouts = result.callouts || [];
          if (!result.callouts.includes('FIRST DOWN!')) {
            result.callouts.unshift('FIRST DOWN!');
            result.callouts = result.callouts.slice(0, 2);
          }
        }

        if (nextDown > 4) {
          f.clockRunning = false;
          result.clockNote = 'TURNOVER ON DOWNS!';
          result.fullPrompt = 'CPU TAKES OVER';
          f.pendingAdvance = {
            type: 'turnover',
            cpuStartYard: Math.max(1, 100 - nextYardLine),
          };
          return;
        }

        if (twoMinPending) {
          f.clockRunning = false;
          result.needsHurryUp = false;
          result.clockNote = nearSideline
            ? 'OUT OF BOUNDS — TWO-MINUTE WARNING'
            : 'TWO-MINUTE WARNING — CLOCK STOPPED';
          f.pendingAdvance = {
            type: 'next_play',
            nextYardLine,
            nextDown,
            nextYardsToGo,
            nextQbX,
            clockRunningAfter: false,
            needsHurryUp: false,
            needsRunoff: false,
            triggerTwoMinWarning: true,
          };
        } else if (nearSideline) {
          f.clockRunning = false;
          result.clockNote = 'OUT OF BOUNDS — CLOCK STOPPED';
          result.needsHurryUp = false;
          f.pendingAdvance = {
            type: 'next_play',
            nextYardLine,
            nextDown,
            nextYardsToGo,
            nextQbX,
            clockRunningAfter: false,
            needsHurryUp: false,
            needsRunoff: false,
          };
        } else if (this._shouldCpuCallTimeout(false)) {
          f.cpuTimeouts -= 1;
          f.clockRunning = false;
          result.needsHurryUp = false;
          result.clockNote = `CPU CALLS TIMEOUT (${f.cpuTimeouts} LEFT) — CLOCK STOPPED`;
          f.pendingAdvance = {
            type: 'next_play',
            nextYardLine,
            nextDown,
            nextYardsToGo,
            nextQbX,
            clockRunningAfter: false,
            needsHurryUp: false,
            needsRunoff: false,
          };
        } else {
          f.clockRunning = true;
          const useHurryUp = inHurryWindow;
          result.needsHurryUp = useHurryUp;
          result.clockNote = useHurryUp
            ? 'IN BOUNDS — HURRY UP!'
            : `IN BOUNDS — ${FULL_GAME.CLOCK_RUNOFF_SEC}s CLOCK RUNOFF`;
          f.pendingAdvance = {
            type: 'next_play',
            nextYardLine,
            nextDown,
            nextYardsToGo,
            nextQbX,
            clockRunningAfter: true,
            needsHurryUp: useHurryUp,
            needsRunoff: !useHurryUp,
          };
          const canTimeout = f.playerTimeouts > 0 && f.clockSec > 0;
          const canRunClock = useHurryUp && f.clockSec > 0;
          if (this.timeoutPopupEl && (canTimeout || canRunClock)) {
            if (this.callTimeoutBtn) {
              this.callTimeoutBtn.classList.toggle('hidden', !canTimeout);
              if (canTimeout) {
                this.callTimeoutBtn.textContent = `CALL TIMEOUT (${f.playerTimeouts} LEFT)`;
              }
            }
            if (this.runClockBtn) {
              this.runClockBtn.classList.toggle('hidden', !canRunClock);
              if (canRunClock) {
                this.runClockBtn.textContent =
                  f.clockSec <= FULL_GAME.CLOCK_RUNOFF_SEC
                    ? f.playerScore <= f.cpuScore
                      ? 'RUN CLOCK (0:04 / END)'
                      : 'RUN OUT CLOCK'
                    : `RUN CLOCK (-${FULL_GAME.CLOCK_RUNOFF_SEC}s)`;
              }
            }
            this.timeoutPopupEl.classList.remove('hidden');
          }
        }
      } else if (result.type === 'INTERCEPTION' || result.type === 'FUMBLE') {
        f.clockRunning = false;
        const turnY = result.impactPoint ? Math.round(result.impactPoint.y) : 5;
        const rawAbs = this.state.yardLine + turnY;
        const isEndZoneTurn = rawAbs >= GAME.DRILL_GOAL_LINE_YARD;
        const cpuStart = isEndZoneTurn
          ? FULL_GAME.TOUCHBACK_YARD_LINE
          : Math.max(1, 100 - clamp(rawAbs, 1, 99));
        const prefix = result.type === 'FUMBLE' ? 'FUMBLE LOST' : 'INTERCEPTED';
        result.clockNote = isEndZoneTurn
          ? `${prefix} IN END ZONE — TOUCHBACK (CPU AT OWN 20)`
          : `${prefix} — CPU BALL AT ${formatYardLine(cpuStart)}`;
        result.fullPrompt = 'CPU TAKES OVER';
        f.pendingAdvance = { type: 'turnover', cpuStartYard: cpuStart };
      } else {
        // INCOMPLETE / KNOCKDOWN / LASER_DESTROYED / SACK
        const isSack = result.type === 'SACK';
        if (isSack && this.state.yardLine - GAME.DRILL_SACK_YARD_LOSS <= 0) {
          // SAFETY! Sacked into own end zone -> CPU +2 pts, free kick punt from own 20
          f.cpuScore += 2;
          f.clockRunning = false;
          if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
          result.label = 'SAFETY!!';
          result.fullHeadlineSub = 'CPU +2 PTS';
          result.clockNote = 'SACKED IN END ZONE — FREE KICK PUNT FROM OWN 20';
          result.fullPrompt = 'PUNT FROM OWN 20';
          f.pendingAdvance = { type: 'safety' };
          return;
        }
        let nextYardLine = this.state.yardLine;
        let nextYardsToGo = this.state.yardsToGo;
        if (isSack) {
          nextYardLine = Math.max(1, this.state.yardLine - GAME.DRILL_SACK_YARD_LOSS);
          nextYardsToGo = this.state.yardsToGo + (this.state.yardLine - nextYardLine);
        }
        const nextDown = this.state.down + 1;
        if (nextDown > 4) {
          f.clockRunning = false;
          result.clockNote = 'TURNOVER ON DOWNS!';
          result.fullPrompt = 'CPU TAKES OVER';
          f.pendingAdvance = {
            type: 'turnover',
            cpuStartYard: Math.max(1, 100 - nextYardLine),
          };
          return;
        }

        if (isSack) {
          if (twoMinPending) {
            f.clockRunning = false;
            result.clockNote = `-${GAME.DRILL_SACK_YARD_LOSS} YDS • TWO-MINUTE WARNING`;
            f.pendingAdvance = {
              type: 'next_play',
              nextYardLine,
              nextDown,
              nextYardsToGo,
              nextQbX: this.qb.x,
              clockRunningAfter: false,
              needsHurryUp: false,
              needsRunoff: false,
              triggerTwoMinWarning: true,
            };
          } else if (this._shouldCpuCallTimeout(false)) {
            f.cpuTimeouts -= 1;
            f.clockRunning = false;
            result.clockNote = `-${GAME.DRILL_SACK_YARD_LOSS} YDS • CPU TIMEOUT (${f.cpuTimeouts} LEFT)`;
            f.pendingAdvance = {
              type: 'next_play',
              nextYardLine,
              nextDown,
              nextYardsToGo,
              nextQbX: this.qb.x,
              clockRunningAfter: false,
              needsHurryUp: false,
              needsRunoff: false,
            };
          } else {
            f.clockRunning = true;
            const useHurryUp = inHurryWindow;
            result.clockNote = useHurryUp
              ? `-${GAME.DRILL_SACK_YARD_LOSS} YDS • CLOCK RUNNING`
              : `-${GAME.DRILL_SACK_YARD_LOSS} YDS • ${FULL_GAME.CLOCK_RUNOFF_SEC}s CLOCK RUNOFF`;
            f.pendingAdvance = {
              type: 'next_play',
              nextYardLine,
              nextDown,
              nextYardsToGo,
              nextQbX: this.qb.x,
              clockRunningAfter: true,
              needsHurryUp: false,
              needsRunoff: !useHurryUp,
            };
            if (f.playerTimeouts > 0 && f.clockSec > 0 && this.timeoutPopupEl && this.callTimeoutBtn) {
              this.callTimeoutBtn.textContent = `CALL TIMEOUT (${f.playerTimeouts} LEFT)`;
              this.timeoutPopupEl.classList.remove('hidden');
            }
          }
        } else {
          f.clockRunning = false;
          result.clockNote = twoMinPending
            ? 'CLOCK STOPPED — TWO-MINUTE WARNING'
            : 'CLOCK STOPPED';
          f.pendingAdvance = {
            type: 'next_play',
            nextYardLine,
            nextDown,
            nextYardsToGo,
            nextQbX: this.qb.x,
            clockRunningAfter: false,
            needsHurryUp: false,
            needsRunoff: false,
            triggerTwoMinWarning: twoMinPending,
          };
        }
      }
    }

    _advanceFullAfterResult() {
      const f = this.state.full;
      if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
      const adv = f.pendingAdvance;
      f.pendingAdvance = null;
      if (!adv) {
        this._enterFullPreSnapOr4thDown();
        return;
      }

      if (adv.type === 'after_two_pt') {
        f.isTwoPtAttempt = false;
        this._afterPlayerScoringDrive(6 + (adv.good ? 2 : 0), true);
        return;
      }

      if (adv.type === 'touchdown') {
        // Check NFL OT immediate walk-off win (e.g., player TD after CPU got 0 or 3, or sudden death)
        if (f.ot.active && f.ot.cpuPossessed && f.playerScore > f.cpuScore) {
          this._showEndScreen();
          return;
        }
        this._showFullPatModal();
        return;
      }

      if (adv.type === 'safety') {
        // Check NFL OT walk-off if safety puts CPU ahead after both possessed (or sudden death)
        if (f.ot.active) {
          f.ot.playerPossessed = true;
          if (f.ot.cpuPossessed && f.cpuScore > f.playerScore) {
            this._showEndScreen();
            return;
          }
        }
        if (f.clockSec <= 0) {
          this._handleFullQuarterExpired({ team: 'safety_punt' });
          return;
        }
        this._triggerFullPunt(20);
        return;
      }

      if (adv.type === 'turnover') {
        if (f.clockSec <= 0) {
          this._handleFullQuarterExpired({
            team: 'cpu',
            startYard: adv.cpuStartYard,
            reason: `CPU takes over at ${formatYardLine(adv.cpuStartYard)} after the turnover`,
          });
          return;
        }
        if (this._checkFullOtAfterPlayerEmpty()) return;
        if (this._isTwoMinWarningPending()) {
          this._showTwoMinWarningModal(() => {
            this._startCpuDrive(adv.cpuStartYard);
          });
          return;
        }
        this._startCpuDrive(adv.cpuStartYard);
        return;
      }

      // Normal next play
      let hitTwoMinWarning = Boolean(adv.triggerTwoMinWarning || this._isTwoMinWarningPending());
      if (!hitTwoMinWarning && adv.needsRunoff) {
        hitTwoMinWarning = this._applyFullClockRunoff(FULL_GAME.CLOCK_RUNOFF_SEC);
      }
      this._updateDrillClockHUD();

      if (f.clockSec <= 0) {
        this.state.yardLine = adv.nextYardLine;
        this.state.down = adv.nextDown;
        this.state.yardsToGo = adv.nextYardsToGo;
        this.qb.x = adv.nextQbX;
        this._handleFullQuarterExpired();
        return;
      }

      if (hitTwoMinWarning) {
        this.state.yardLine = adv.nextYardLine;
        this.state.down = adv.nextDown;
        this.state.yardsToGo = adv.nextYardsToGo;
        this.qb.x = adv.nextQbX;
        this.state.turn += 1;
        this._showTwoMinWarningModal(() => {
          this._enterFullPreSnapOr4thDown();
        });
        return;
      }

      if (adv.needsHurryUp && adv.nextDown < 4) {
        this._startHurryUp(adv);
        return;
      }

      this.state.yardLine = adv.nextYardLine;
      this.state.down = adv.nextDown;
      this.state.yardsToGo = adv.nextYardsToGo;
      this.qb.x = adv.nextQbX;
      this.qb.y = DEFAULT_QB.y;
      this.state.turn += 1;
      this._enterFullPreSnapOr4thDown();
    }

    _afterPlayerScoringDrive(pointsJustScored, isTd) {
      const f = this.state.full;
      if (f.ot.active) {
        if (!f.ot.playerPossessed) {
          f.ot.playerPossessed = true;
          f.ot.playerFirstScore = pointsJustScored;
          if (f.ot.cpuPossessed) {
            // Both teams have now possessed in OT
            if (f.playerScore !== f.cpuScore) {
              this._showEndScreen();
              return;
            }
            // Still tied -> sudden death continues!
          }
        } else {
          // Sudden death score wins!
          this._showEndScreen();
          return;
        }
      }
      if (f.clockSec <= 0) {
        this._handleFullQuarterExpired({
          team: 'cpu',
          startYard: FULL_GAME.KICKOFF_YARD_LINE,
          reason: `CPU receives the kickoff at ${formatYardLine(FULL_GAME.KICKOFF_YARD_LINE)}`,
        });
        return;
      }
      if (this._isTwoMinWarningPending()) {
        this._showTwoMinWarningModal(() => {
          this._showPlayerKickoffModal();
        });
        return;
      }
      this._showPlayerKickoffModal();
    }

    _showPlayerKickoffModal() {
      const f = this.state.full;
      if (!f) return;
      f.clockRunning = false;
      f.awaitingAction = 'kickoff_choice';
      if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
      this._saveFullGame();

      const qLabel = f.quarter <= 4 ? `Q${f.quarter}` : 'OT';
      this._showDecisionModal({
        kicker: `${qLabel} ${formatClock(f.clockSec)}  •  YOU ${f.playerScore} – ${f.cpuScore} CPU`,
        title: 'KICKOFF — DECLARE PLAY',
        desc: 'Choose a standard kickoff (CPU starts at OWN 25) or declare an Onside Kick (~5% chance to recover near midfield; failure gives CPU prime field position).',
        buttons: [
          {
            label: 'STANDARD KICKOFF (CPU AT OWN 25)',
            primary: true,
            onClick: () => {
              f.awaitingAction = null;
              this._hideDecisionModal();
              this._startCpuDrive(FULL_GAME.KICKOFF_YARD_LINE);
            },
          },
          {
            label: 'DECLARE ONSIDE KICK (~5% RECOVERY)',
            primary: false,
            onClick: () => {
              f.awaitingAction = null;
              this._hideDecisionModal();
              this._attemptPlayerOnsideKick();
            },
          },
        ],
      });
    }

    _attemptPlayerOnsideKick() {
      const f = this.state.full;
      if (!f) return;
      const recovered = Math.random() < 0.05;
      if (recovered) {
        const recYard = 45 + Math.floor(Math.random() * 4); // OWN 45-48
        this._showDecisionModal({
          kicker: 'ONSIDE KICK ATTEMPTED!',
          title: 'ONSIDE KICK RECOVERED!!',
          desc: `Your hands team dives on the loose ball! YOU retain possession at ${formatYardLine(recYard)}!`,
          buttons: [
            {
              label: `TAKE THE FIELD AT ${formatYardLine(recYard)}`,
              primary: true,
              onClick: () => {
                this._hideDecisionModal();
                this._startPlayerFullDrive(recYard);
              },
            },
          ],
        });
      } else {
        const cpuRecYard = 52 + Math.floor(Math.random() * 5); // CPU starts at OPP 44-48
        this._showDecisionModal({
          kicker: 'ONSIDE KICK ATTEMPTED!',
          title: 'ONSIDE KICK FAILED',
          desc: `CPU hands team cleanly recovers the onside kick! CPU takes over in prime territory at ${formatYardLine(cpuRecYard)}.`,
          buttons: [
            {
              label: `DEFEND CPU AT ${formatYardLine(cpuRecYard)}`,
              primary: true,
              onClick: () => {
                this._hideDecisionModal();
                this._startCpuDrive(cpuRecYard);
              },
            },
          ],
        });
      }
    }

    _checkFullOtAfterPlayerEmpty() {
      const f = this.state.full;
      if (!f.ot.active) return false;
      f.ot.playerPossessed = true;
      if (f.ot.cpuPossessed && f.cpuScore > f.playerScore) {
        this._showEndScreen();
        return true;
      }
      return false;
    }

    _handleFullQuarterExpired(nextPossession = null) {
      const f = this.state.full;
      f.clockRunning = false;
      this._closePlayCallModal();
      const qDur = f.quarterDuration || FULL_GAME.QUARTER_DURATION;
      if (f.quarter === 1 || f.quarter === 3) {
        const finishedQ = f.quarter;
        f.quarter += 1;
        f.clockSec = qDur;
        f.twoMinWarningDone = false;
        this._flipQuarterWind();
        this._updateHUD();
        this._saveFullGame();
        const windMsg =
          this.state.wind && this.state.wind.mph > 0
            ? ' Sides and wind direction have flipped!'
            : ' Teams switch sides of the field.';
        const possMsg =
          nextPossession && nextPossession.team === 'cpu'
            ? `${nextPossession.reason || `CPU takes over at ${formatYardLine(nextPossession.startYard)}`}.`
            : nextPossession && nextPossession.team === 'player'
            ? `${nextPossession.reason || `You take over 1st & 10 at ${formatYardLine(nextPossession.startYard)}`}.`
            : nextPossession && nextPossession.team === 'safety_punt'
            ? 'You must free-kick punt from OWN 20 after the safety.'
            : `You keep possession at ${formatYardLine(this.state.yardLine)}.`;
        this._showDecisionModal({
          kicker: `END OF QUARTER ${finishedQ}`,
          title: `START OF Q${f.quarter}`,
          desc: `YOU ${f.playerScore} – ${f.cpuScore} CPU. ${possMsg}${windMsg}`,
          buttons: [
            {
              label: `START Q${f.quarter}`,
              primary: true,
              onClick: () => {
                this._hideDecisionModal();
                if (nextPossession && nextPossession.team === 'cpu') {
                  this._startCpuDrive(nextPossession.startYard);
                } else if (nextPossession && nextPossession.team === 'player') {
                  this._startPlayerFullDrive(nextPossession.startYard);
                } else if (nextPossession && nextPossession.team === 'safety_punt') {
                  this._triggerFullPunt(20);
                } else {
                  this._enterFullPreSnapOr4thDown();
                }
              },
            },
          ],
        });
        return;
      }

      if (f.quarter === 2) {
        f.quarter = 3;
        f.clockSec = qDur;
        f.twoMinWarningDone = false;
        f.playerTimeouts = FULL_GAME.TIMEOUTS_PER_HALF;
        f.cpuTimeouts = FULL_GAME.TIMEOUTS_PER_HALF;
        this._flipQuarterWind();
        const secondHalfReceiver = f.firstHalfReceiver === 'player' ? 'cpu' : 'player';
        this._updateHUD();
        this._saveFullGame();
        this._showDecisionModal({
          kicker: 'HALFTIME',
          title: `YOU ${f.playerScore} – ${f.cpuScore} CPU`,
          desc:
            secondHalfReceiver === 'player'
              ? 'Timeouts reset (3 each) and wind flips. You receive the 2nd-half kickoff!'
              : 'Timeouts reset (3 each) and wind flips. CPU receives the 2nd-half kickoff!',
          buttons: [
            {
              label: 'START 2ND HALF',
              primary: true,
              onClick: () => {
                this._hideDecisionModal();
                if (secondHalfReceiver === 'player') {
                  this._startPlayerFullDrive(FULL_GAME.KICKOFF_YARD_LINE);
                } else {
                  this._showPlayerKickoffModal();
                }
              },
            },
          ],
        });
        return;
      }

      if (f.quarter === 4) {
        if (f.playerScore === f.cpuScore) {
          this._startFullOvertime();
          return;
        }
        this._showEndScreen();
        return;
      }

      // OT clock expired -> Playoff games continue to another OT if tied; regular season can end in tie
      if (
        f.playerScore === f.cpuScore &&
        this.state.seasonContext &&
        this.state.seasonContext.isPlayoff
      ) {
        f.quarter += 1;
        f.clockSec = FULL_GAME.OT_DURATION;
        f.clockRunning = false;
        f.twoMinWarningDone = false;
        this._flipQuarterWind();
        this._updateHUD();
        this._startPlayerFullDrive(FULL_GAME.KICKOFF_YARD_LINE);
        return;
      }
      this._showEndScreen();
    }

    _startFullOvertime() {
      const f = this.state.full;
      f.quarter = 5;
      f.clockSec = FULL_GAME.OT_DURATION;
      f.clockRunning = false;
      f.twoMinWarningDone = false;
      f.playerTimeouts = 2;
      f.cpuTimeouts = 2;
      f.ot = {
        active: true,
        playerPossessed: false,
        cpuPossessed: false,
        playerFirstScore: 0,
        cpuFirstScore: 0,
      };
      this._flipQuarterWind();
      this._updateHUD();
      this._saveFullGame();
      if (this.audio && typeof this.audio.playStadiumOrgan === 'function') {
        this.audio.playStadiumOrgan('charge');
      }
      if (this.audio && typeof this.audio.announceClip === 'function') {
        this.audio.announceClip('overtime', { delayMs: 120, emphatic: true });
      }
      this._startFullCoinToss(true);
    }

    _startCpuDrive(startYardLine) {
      if (this.fgMinigame && this.fgMinigame.isActive()) return;
      const f = this.state.full;
      f.possession = 'cpu';
      f.awaitingAction = 'cpu_drive';
      f.cpuStartYard = clamp(Math.round(startYardLine), 1, 99);
      f.clockRunning = false;

      // Same-Game Async Online Multiplayer: hand possession over to the opponent instead of CPU sim
      if (this.state.isOnlineMatchSession) {
        if (this._onlineHandoffInFlight) return;
        const onlineCtx = this.state.seasonContext;
        if (onlineCtx && typeof onlineCtx.onPossessionEnd === 'function') {
          this._onlineHandoffInFlight = true;
          if (this.audio && typeof this.audio.stopAll === 'function') {
            this.audio.stopAll();
          }
          const handoffSnap = this._buildFullGameSnapshot();
          this.state.seasonContext = null;
          this.state.seasonTheme = null;
          this.state.phase = 'MENU';
          if (this.timeoutPopupEl) this.timeoutPopupEl.classList.add('hidden');
          if (this.decisionOverlayEl) this.decisionOverlayEl.classList.add('hidden');
          if (this.playCallOverlayEl) this.playCallOverlayEl.classList.add('hidden');
          if (this.cpuDriveOverlayEl) this.cpuDriveOverlayEl.classList.add('hidden');
          this._hideInGameHUD();
          onlineCtx.onPossessionEnd({
            nextStartYard: f.cpuStartYard,
            snapshot: handoffSnap,
          });
        }
        // Hard guard: never fall through to the offline CPU drive simulator in an online match
        return;
      }

      this._saveFullGame();

      const sim = global.QBFullGame.simulateCpuDrive({
        startYardLine: f.cpuStartYard,
        difficulty: this.state.difficulty,
        quarter: f.quarter,
        clockSec: f.clockSec,
        cpuScore: f.cpuScore,
        playerScore: f.playerScore,
        cpuTimeouts: f.cpuTimeouts,
        twoMinWarningDone: f.twoMinWarningDone,
        otState: f.ot.active
          ? {
              active: true,
              playerScoredTd: f.ot.playerPossessed && f.ot.playerFirstScore >= 6,
              cpuPossessed: f.ot.cpuPossessed,
              mustScore: f.ot.playerPossessed && f.playerScore > f.cpuScore,
            }
          : null,
        wind: this.state.wind,
        quarterDuration: f.quarterDuration || FULL_GAME.QUARTER_DURATION,
        cpuDriveMod:
          this.state.seasonContext && this.state.seasonContext.cpuOffMod
            ? this.state.seasonContext.cpuOffMod.cpuDriveMod
            : null,
      });

      this._activeCpuSim = {
        sim,
        index: 0,
        lastPlay: null,
        startScoreCpu: f.cpuScore,
        startYardLine: f.cpuStartYard,
        shownPlays: [],
      };

      if (this.cpuDriveTitleEl) {
        this.cpuDriveTitleEl.textContent = `CPU BALL AT ${formatYardLine(f.cpuStartYard)}`;
      }
      if (this.cpuDriveScoreEl) {
        this.cpuDriveScoreEl.textContent = `YOU ${f.playerScore} – ${f.cpuScore} CPU`;
      }
      if (this.cpuDriveClockEl) {
        this.cpuDriveClockEl.textContent = `${f.quarter <= 4 ? `Q${f.quarter}` : 'OT'} ${formatClock(f.clockSec)}`;
      }
      if (this.cpuDriveLogEl) this.cpuDriveLogEl.innerHTML = '';
      if (this.cpuDriveSummaryEl) {
        this.cpuDriveSummaryEl.textContent = '';
        this.cpuDriveSummaryEl.classList.add('hidden');
      }
      if (this.cpuDriveTimeoutBtn) this.cpuDriveTimeoutBtn.classList.add('hidden');
      if (this.cpuDriveSkipBtn) {
        this.cpuDriveSkipBtn.classList.remove('hidden');
        this.cpuDriveSkipBtn.disabled = true;
      }
      if (this.cpuDriveContinueBtn) this.cpuDriveContinueBtn.classList.add('hidden');
      if (this.cpuDriveOverlayEl) this.cpuDriveOverlayEl.classList.remove('hidden');
      this._drawCpuDriveGraph(f.cpuStartYard, []);

      this._cpuModalLockoutUntil = performance.now() + 420;
      if (this._cpuLockoutTimer) clearTimeout(this._cpuLockoutTimer);
      this._cpuLockoutTimer = setTimeout(() => {
        this._cpuLockoutTimer = null;
        if (this.cpuDriveSkipBtn) this.cpuDriveSkipBtn.disabled = false;
      }, 420);

      this._syncCpuHudHeader({
        down: 1,
        yardsToGo: Math.min(10, 100 - f.cpuStartYard),
        yardLine: f.cpuStartYard,
        clockAfter: f.clockSec,
        quarterAfter: f.quarter,
      });

      if (this._cpuDriveTimer) {
        clearTimeout(this._cpuDriveTimer);
        this._cpuDriveTimer = null;
      }
      this._stepCpuDriveTicker();
    }

    _stepCpuDriveTicker() {
      if (!this._activeCpuSim) return;
      const { sim, index } = this._activeCpuSim;
      if (index < sim.plays.length) {
        const play = sim.plays[index];
        this._activeCpuSim.lastPlay = play;
        this._renderCpuPlayItem(play);
        if (play.isScoring) {
          this.audio.playCrowdForOpponentEvent('good', 'medium');
        } else if (play.isTurnover) {
          this.audio.playCrowdForOpponentEvent('bad', 'medium');
        }
        this._activeCpuSim.index += 1;

        const f = this.state.full;
        const isLateWindow =
          (play.quarterAfter === 2 || play.quarterAfter === 4 || play.quarterAfter >= 5) &&
          play.clockAfter <= 180;
        const canCallTo =
          isLateWindow &&
          f.playerTimeouts > 0 &&
          Boolean(play.clockRunningAfter) &&
          this._activeCpuSim.index < sim.plays.length;

        if (this.cpuDriveTimeoutBtn) {
          this.cpuDriveTimeoutBtn.classList.toggle('hidden', !canCallTo);
          if (canCallTo) {
            this.cpuDriveTimeoutBtn.textContent = `CALL TIMEOUT (${f.playerTimeouts} LEFT)`;
          }
        }

        if (this._activeCpuSim.index >= sim.plays.length) {
          this._completeCpuDriveTickerView();
          return;
        }

        const count = Math.max(1, sim.plays.length);
        const normalMs = clamp(Math.round(3800 / count), 360, 720);
        // Give extra time between plays late in a half/game so player can react and call timeout
        const delayMs = canCallTo ? 1350 : isLateWindow ? 850 : normalMs;
        this._cpuDriveTimer = setTimeout(() => this._stepCpuDriveTicker(), delayMs);
      } else {
        this._completeCpuDriveTickerView();
      }
    }

    _triggerPlayerTimeoutOnCpuDrive() {
      if (!this._activeCpuSim || !this.state.full) return;
      const f = this.state.full;
      const play = this._activeCpuSim.lastPlay;
      if (!play || f.playerTimeouts <= 0 || !play.clockRunningAfter) return;

      if (this._cpuDriveTimer) {
        clearTimeout(this._cpuDriveTimer);
        this._cpuDriveTimer = null;
      }

      f.playerTimeouts -= 1;
      if (this.cpuDriveTimeoutBtn) this.cpuDriveTimeoutBtn.classList.add('hidden');
      if (this.audio && typeof this.audio.playWhistle === 'function') {
        this.audio.playWhistle('double', 0);
      }
      if (this.audio && typeof this.audio.announceClip === 'function') {
        this.audio.announceClip('timeout', { delayMs: 340, emphatic: false });
      }

      // Refund the runoff from that play (keep live play time: ~3s on a kneel, ~6s on a normal play)
      const livePlaySec = play.isKneel ? 3 : 6;
      const restoredClock = Math.max(
        play.clockAfter,
        Math.max(0, (play.clockBefore ?? play.clockAfter) - livePlaySec)
      );

      // A timeout called when the clock has already hit 0:00 still ends the quarter/game
      if (restoredClock <= 0) {
        this._renderCpuPlayItem({
          text: `TIMEOUT AT 0:00 — CLOCK EXPIRED!`,
          yardLine: play.yardLine,
          down: play.down,
          yardsToGo: play.yardsToGo,
          clockAfter: 0,
          quarterAfter: play.quarterAfter,
          tone: 'info',
        });
        this._completeCpuDriveTickerView();
        return;
      }

      this._renderCpuPlayItem({
        text: `YOU CALL TIMEOUT (${f.playerTimeouts} LEFT) — CLOCK STOPPED!`,
        yardLine: play.yardLine,
        down: play.down,
        yardsToGo: play.yardsToGo,
        clockAfter: restoredClock,
        quarterAfter: play.quarterAfter,
        tone: 'info',
      });

      // Re-simulate the remainder of the CPU drive from this exact spot & restored clock
      const nextSim = global.QBFullGame.simulateCpuDrive({
        startYardLine: play.yardLine,
        startDown: play.down,
        startYardsToGo: play.yardsToGo,
        difficulty: this.state.difficulty,
        quarter: play.quarterAfter,
        clockSec: restoredClock,
        cpuScore: f.cpuScore,
        playerScore: f.playerScore,
        cpuTimeouts: f.cpuTimeouts,
        twoMinWarningDone: f.twoMinWarningDone || restoredClock <= FULL_GAME.TWO_MIN_WARNING,
        otState: f.ot.active
          ? {
              active: true,
              playerScoredTd: f.ot.playerPossessed && f.ot.playerFirstScore >= 6,
              cpuPossessed: f.ot.cpuPossessed,
              mustScore: f.ot.playerPossessed && f.playerScore > f.cpuScore,
            }
          : null,
        wind: this.state.wind,
        quarterDuration: f.quarterDuration || FULL_GAME.QUARTER_DURATION,
        cpuDriveMod:
          this.state.seasonContext && this.state.seasonContext.cpuOffMod
            ? this.state.seasonContext.cpuOffMod.cpuDriveMod
            : null,
      });

      const prevShown = this._activeCpuSim ? this._activeCpuSim.shownPlays.slice() : [];
      const prevStartYd = this._activeCpuSim ? this._activeCpuSim.startYardLine : play.yardLine;
      this._activeCpuSim = {
        sim: nextSim,
        index: 0,
        lastPlay: null,
        startScoreCpu: f.cpuScore,
        startYardLine: prevStartYd,
        shownPlays: prevShown,
      };
      this._updateHUD();
      this._syncCpuHudHeader({
        down: play.down,
        yardsToGo: play.yardsToGo,
        yardLine: play.yardLine,
        clockAfter: restoredClock,
        quarterAfter: play.quarterAfter,
      });
      this._cpuDriveTimer = setTimeout(() => this._stepCpuDriveTicker(), 850);
    }

    _syncCpuHudHeader(play) {
      const f = this.state.full;
      if (!f || !play) return;
      const qLbl = play.quarterAfter <= 4 ? `Q${play.quarterAfter}` : 'OT';
      if (this.hudClockEl && Number.isFinite(play.clockAfter)) {
        this.hudClockEl.textContent = `${qLbl} ${formatClock(play.clockAfter)}`;
      }
      if (this.hudTurnEl && Number.isFinite(play.yardLine)) {
        const clampedYd = clamp(Math.round(play.yardLine), 1, 99);
        const spotText =
          play.yardLine >= 100
            ? 'END ZONE'
            : play.yardLine <= 0
            ? 'OWN EZ'
            : formatYardLine(clampedYd);
        const ddText =
          play.down && play.down <= 4
            ? formatDownDistance(play.down, play.yardsToGo || 10, clampedYd)
            : 'CPU DRIVE';
        this.hudTurnEl.textContent = `CPU ${ddText}  •  ${spotText}  •  TO: ${f.playerTimeouts}`;
      }
      if (play.isScoring && this.hudScoreEl && this._activeCpuSim) {
        const newCpu = this._activeCpuSim.startScoreCpu + this._activeCpuSim.sim.pointsScored;
        this.hudScoreEl.textContent = `YOU ${f.playerScore} – ${newCpu} CPU`;
      }
    }

    _drawCpuDriveGraph(startYardLine, shownPlays) {
      const canvas = this.cpuDriveGraphCanvas;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(240, Math.floor(rect.width || 360));
      const cssH = Math.max(68, Math.floor(rect.height || 78));
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssW, cssH);

      const padL = 22;
      const padR = 22;
      const plotW = cssW - padL - padR;
      const baseY = cssH - 18;
      const topY = 10;
      const xForYard = (yd) => padL + (clamp(yd, 0, 100) / 100) * plotW;

      // Subtle vertical grid ticks at 0, 20, 40, 50, 60, 80, 100
      const ticks = [0, 20, 40, 50, 60, 80, 100];
      ctx.font = '700 9px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const yd of ticks) {
        const tx = xForYard(yd);
        ctx.strokeStyle =
          yd === 100
            ? 'rgba(239, 68, 68, 0.45)'
            : yd === 50
            ? 'rgba(255, 255, 255, 0.28)'
            : 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = yd === 50 || yd === 100 ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(tx, topY);
        ctx.lineTo(tx, baseY + 3);
        ctx.stroke();

        ctx.fillStyle =
          yd === 100
            ? 'rgba(239, 68, 68, 0.85)'
            : yd === 0
            ? 'rgba(255, 255, 255, 0.5)'
            : 'rgba(255, 255, 255, 0.45)';
        const lbl = yd === 0 ? 'OWN' : yd === 100 ? 'TD' : yd <= 50 ? String(yd) : String(100 - yd);
        ctx.fillText(lbl, tx, baseY + 5);
      }

      // Main straight horizontal field-position baseline
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(xForYard(0), baseY);
      ctx.lineTo(xForYard(100), baseY);
      ctx.stroke();

      // Starting spot marker on baseline
      const startX = xForYard(startYardLine);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(startX, baseY, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Filter to actual field-position plays (skip warnings/timeouts)
      const movePlays = (shownPlays || []).filter(
        (p) => !p.isWarning && p.tone !== 'info' && Number.isFinite(p.yardLine)
      );
      if (movePlays.length === 0) {
        ctx.restore();
        return;
      }

      const availH = Math.max(16, baseY - topY - 4);
      const rowStep = Math.min(8, availH / Math.max(1, movePlays.length));
      let prevYd = startYardLine;
      let prevRowY = baseY;

      movePlays.forEach((p, idx) => {
        const fromYd = Number.isFinite(p.startYard) ? p.startYard : prevYd;
        const toYd = clamp(p.yardLine, 0, 100);
        const rowY = baseY - (idx + 1) * rowStep;
        const x1 = xForYard(fromYd);
        const x2 = xForYard(toYd);

        // Subtle vertical step connector from previous play's landing spot
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x1, prevRowY);
        ctx.lineTo(x1, rowY);
        ctx.stroke();

        // Horizontal play segment showing field position change
        let color = '#eab308';
        if (p.isScoring) color = '#ef4444';
        else if (p.isTurnover || toYd < fromYd) color = '#22c55e';
        else if (toYd === fromYd) color = 'rgba(255, 255, 255, 0.45)';
        else if (p.tone === 'warn') color = '#fb923c';

        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, rowY);
        ctx.lineTo(x2, rowY);
        ctx.stroke();

        // Landing spot dot
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x2, rowY, idx === movePlays.length - 1 ? 3.2 : 2.1, 0, Math.PI * 2);
        ctx.fill();

        prevYd = toYd;
        prevRowY = rowY;
      });

      ctx.restore();
    }

    _renderCpuPlayItem(play) {
      const f = this.state.full;
      if (this._activeCpuSim) {
        this._activeCpuSim.shownPlays.push(play);
        this._drawCpuDriveGraph(
          this._activeCpuSim.startYardLine,
          this._activeCpuSim.shownPlays
        );
      }
      if (this.cpuDriveClockEl) {
        const qLbl = play.quarterAfter <= 4 ? `Q${play.quarterAfter}` : 'OT';
        this.cpuDriveClockEl.textContent = `${qLbl} ${formatClock(play.clockAfter)}`;
      }
      if (play.isScoring && this.cpuDriveScoreEl && this._activeCpuSim) {
        const newCpu = this._activeCpuSim.startScoreCpu + this._activeCpuSim.sim.pointsScored;
        this.cpuDriveScoreEl.textContent = `YOU ${f.playerScore} – ${newCpu} CPU`;
      }
      this._syncCpuHudHeader(play);
      if (this.cpuDriveLogEl) {
        const div = document.createElement('div');
        div.className = 'cpu-play-item';
        div.dataset.tone = play.tone || 'neutral';
        const qLbl = play.quarterAfter <= 4 ? `Q${play.quarterAfter}` : 'OT';
        div.innerHTML = `<span>${play.text}</span><span class="cpu-play-time">${qLbl} ${formatClock(play.clockAfter)}</span>`;
        this.cpuDriveLogEl.prepend(div);
        this.cpuDriveLogEl.scrollTop = 0;
      }
    }

    _skipCpuDriveTicker() {
      if (!this._activeCpuSim) return;
      if (performance.now() < (this._cpuModalLockoutUntil || 0)) return;
      if (this._cpuDriveTimer) {
        clearTimeout(this._cpuDriveTimer);
        this._cpuDriveTimer = null;
      }
      if (this.cpuDriveTimeoutBtn) this.cpuDriveTimeoutBtn.classList.add('hidden');
      const { sim } = this._activeCpuSim;
      while (this._activeCpuSim.index < sim.plays.length) {
        this._renderCpuPlayItem(sim.plays[this._activeCpuSim.index]);
        this._activeCpuSim.index += 1;
      }
      this._completeCpuDriveTickerView();
    }

    _completeCpuDriveTickerView() {
      if (this._cpuDriveTimer) {
        clearTimeout(this._cpuDriveTimer);
        this._cpuDriveTimer = null;
      }
      if (this.cpuDriveTimeoutBtn) this.cpuDriveTimeoutBtn.classList.add('hidden');
      if (!this._activeCpuSim) return;
      const { sim } = this._activeCpuSim;
      if (this.cpuDriveSummaryEl) {
        this.cpuDriveSummaryEl.textContent = sim.summaryText;
        this.cpuDriveSummaryEl.classList.remove('hidden');
      }
      if (this.cpuDriveSkipBtn) this.cpuDriveSkipBtn.classList.add('hidden');
      if (this.cpuDriveContinueBtn) {
        this.cpuDriveContinueBtn.classList.remove('hidden');
        this.cpuDriveContinueBtn.disabled = true;
        this._cpuContinueLockoutUntil = performance.now() + 380;
        if (this._cpuContinueLockoutTimer) clearTimeout(this._cpuContinueLockoutTimer);
        this._cpuContinueLockoutTimer = setTimeout(() => {
          this._cpuContinueLockoutTimer = null;
          if (this.cpuDriveContinueBtn) this.cpuDriveContinueBtn.disabled = false;
        }, 380);
      }
    }

    _finishCpuDriveTicker() {
      if (!this._activeCpuSim) return;
      if (performance.now() < (this._cpuContinueLockoutUntil || 0)) return;
      const { sim } = this._activeCpuSim;
      this._activeCpuSim = null;
      if (this.cpuDriveOverlayEl) this.cpuDriveOverlayEl.classList.add('hidden');

      const f = this.state.full;
      f.cpuScore += sim.pointsScored;
      f.playerScore += sim.playerPointsScored || 0;
      f.quarter = sim.endQuarter;
      f.clockSec = sim.endClockSec;
      f.cpuTimeouts = sim.endCpuTimeouts;
      f.twoMinWarningDone = sim.endTwoMinWarningDone;
      f.awaitingAction = null;

      for (let i = 0; i < (sim.windFlips || 0); i++) {
        this._flipQuarterWind();
      }

      if (sim.cpuStatsDelta) {
        f.stats.cpuPlays += sim.cpuStatsDelta.plays;
        f.stats.cpuYards += sim.cpuStatsDelta.yards;
        f.stats.cpuTds += sim.cpuStatsDelta.tds;
        f.stats.cpuFgs += sim.cpuStatsDelta.fgs;
        f.stats.cpuTurnovers += sim.cpuStatsDelta.turnovers;
        f.stats.cpuSacks = (f.stats.cpuSacks || 0) + (sim.cpuStatsDelta.sacks || 0);
      }
      this._updateHUD();

      // Check OT outcomes after CPU possession
      if (f.ot.active) {
        if (!f.ot.cpuPossessed) {
          f.ot.cpuPossessed = true;
          f.ot.cpuFirstScore = sim.pointsScored;
          if (f.ot.playerPossessed && f.cpuScore !== f.playerScore) {
            this._showEndScreen();
            return;
          }
          if ((sim.playerPointsScored || 0) > 0 && f.playerScore > f.cpuScore) {
            this._showEndScreen();
            return;
          }
        } else if (sim.pointsScored > 0 || (sim.playerPointsScored || 0) > 0) {
          this._showEndScreen();
          return;
        }
      }

      if (sim.halfEnded || sim.gameEnded || f.clockSec <= 0) {
        if (!sim.halfEnded && !sim.gameEnded && (f.quarter === 1 || f.quarter === 3)) {
          this._handleFullQuarterExpired({
            team: 'player',
            startYard: sim.playerStartYard,
            reason: `You take over 1st & 10 at ${formatYardLine(sim.playerStartYard)}`,
          });
        } else {
          this._handleFullQuarterExpired();
        }
        return;
      }

      // Situational CPU Onside Kick when trailing late in Q4 after scoring
      const cpuJustScored = sim.outcome === 'TOUCHDOWN' || sim.outcome === 'FG_GOOD';
      const cpuTrailingLate =
        cpuJustScored &&
        f.quarter === 4 &&
        f.clockSec <= 180 &&
        f.playerScore > f.cpuScore &&
        f.playerScore - f.cpuScore <= 10;
      if (cpuTrailingLate) {
        const cpuRecovered = Math.random() < 0.05;
        if (cpuRecovered) {
          const cpuRecYard = 45 + Math.floor(Math.random() * 4);
          this._showDecisionModal({
            kicker: 'CPU DECLARES ONSIDE KICK!',
            title: 'CPU RECOVERS ONSIDE KICK!',
            desc: `Trailing late in Q4, CPU attempted an onside kick and RECOVERED at ${formatYardLine(cpuRecYard)}!`,
            buttons: [
              {
                label: `DEFEND CPU AT ${formatYardLine(cpuRecYard)}`,
                primary: true,
                onClick: () => {
                  this._hideDecisionModal();
                  this._startCpuDrive(cpuRecYard);
                },
              },
            ],
          });
        } else {
          const playerRecYard = 52 + Math.floor(Math.random() * 5);
          this._showDecisionModal({
            kicker: 'CPU DECLARES ONSIDE KICK!',
            title: 'YOU RECOVER THE ONSIDE KICK!',
            desc: `Trailing late in Q4, CPU attempted an onside kick — your hands team secured it at ${formatYardLine(playerRecYard)}!`,
            buttons: [
              {
                label: `TAKE OVER AT ${formatYardLine(playerRecYard)}`,
                primary: true,
                onClick: () => {
                  this._hideDecisionModal();
                  this._startPlayerFullDrive(playerRecYard);
                },
              },
            ],
          });
        }
        return;
      }

      this._startPlayerFullDrive(sim.playerStartYard);
    }

    _showFullEndScreen() {
      const f = this.state.full;
      if (global.QBAnalytics && f) {
        const isSeason = Boolean(this.state.seasonContext);
        const result =
          f.playerScore > f.cpuScore ? 'win' : f.playerScore < f.cpuScore ? 'loss' : 'tie';
        global.QBAnalytics.track('game_complete', {
          mode: isSeason ? 'season' : 'full',
          difficulty: this.state.difficulty,
          weather: this.state.weatherMode,
          player_score: f.playerScore,
          cpu_score: f.cpuScore,
          result,
          is_season: isSeason,
        });
      }
      if (this.state.seasonContext && typeof this.state.seasonContext.onComplete === 'function') {
        const ctx = this.state.seasonContext;
        const passAttempts = this.state.turnScores.filter((t) => isPassAttemptType(t.type));
        const completions = passAttempts.filter((t) => t.type === 'COMPLETE');
        const ints = this.state.turnScores.filter((t) => t.type === 'INTERCEPTION').length;
        const fumbles = this.state.turnScores.filter((t) => t.type === 'FUMBLE');
        const qbFumbles = fumbles.filter((t) => t.isScramble).length;
        const rbFumbles = fumbles.length - qbFumbles;

        const userBox = {
          qbComp: completions.length,
          qbAtt: passAttempts.length,
          qbPassYards: f.stats.playerPassYards || 0,
          qbPassTds: f.stats.playerPassTds || 0,
          qbInts: ints,
          qbRushAtt: f.stats.playerQbRushAtt || 0,
          qbRushYards: f.stats.playerQbRushYards || 0,
          qbRushTds: f.stats.playerQbRushTds || 0,
          qbFumbles,
          rbAtt: f.stats.playerRbAtt || 0,
          rbYards: f.stats.playerRbYards || 0,
          rbTds: f.stats.playerRbTds || 0,
          rbFumbles,
          recCatches: completions.length,
          recYards: f.stats.playerPassYards || 0,
          recYac: f.stats.playerRecYac || 0,
          recTds: f.stats.playerPassTds || 0,
          recFumbles: 0,
          defTurnovers: f.stats.cpuTurnovers || 0,
          defYardsAllowed: f.stats.cpuYards || 0,
          defPointsAllowed: f.cpuScore,
          defSacks: f.stats.cpuSacks || 0,
          fgMade: f.stats.playerFgMade || 0,
          fgAtt: f.stats.playerFgAtt || 0,
          patMade: f.stats.playerPatMade || 0,
          patAtt: f.stats.playerPatAtt || 0,
          punts: f.stats.playerPunts || 0,
          puntYards: f.stats.playerPuntYards || 0,
        };

        const oppOffYds = f.stats.cpuYards || 0;
        const oppPassYds = Math.round(oppOffYds * 0.65);
        const oppRushYds = Math.max(0, oppOffYds - oppPassYds);
        const oppBox = {
          qbComp: Math.max(1, Math.round(oppPassYds / 11)),
          qbAtt: Math.max(2, Math.round(oppPassYds / 7.2)),
          qbPassYards: oppPassYds,
          qbPassTds: Math.ceil((f.stats.cpuTds || 0) * 0.6),
          qbInts: f.stats.cpuTurnovers || 0,
          qbRushAtt: 2,
          qbRushYards: Math.round(oppRushYds * 0.12),
          qbRushTds: 0,
          qbFumbles: 0,
          rbAtt: Math.max(4, Math.round((oppRushYds * 0.88) / 4.2)),
          rbYards: Math.round(oppRushYds * 0.88),
          rbTds: Math.floor((f.stats.cpuTds || 0) * 0.4),
          rbFumbles: 0,
          recCatches: Math.max(1, Math.round(oppPassYds / 11)),
          recYards: oppPassYds,
          recYac: Math.round(oppPassYds * 0.32),
          recTds: Math.ceil((f.stats.cpuTds || 0) * 0.6),
          recFumbles: 0,
          defTurnovers: ints + fumbles.length,
          defYardsAllowed: (f.stats.playerPassYards || 0) + (f.stats.playerRushYards || 0),
          defPointsAllowed: f.playerScore,
          defSacks: this.state.turnScores.filter((t) => t.type === 'SACK').length,
          fgMade: f.stats.cpuFgs || 0,
          fgAtt: f.stats.cpuFgs || 0,
          patMade: f.stats.cpuTds || 0,
          patAtt: f.stats.cpuTds || 0,
          punts: 3,
          puntYards: 130,
        };

        if (this.audio && typeof this.audio.stopAll === 'function') {
          this.audio.stopAll();
        }
        this.state.seasonContext = null;
        this.state.seasonTheme = null;
        this.state.phase = 'MENU';
        this._hideInGameHUD();
        ctx.onComplete({
          userScore: f.playerScore,
          oppScore: f.cpuScore,
          ot: f.quarter >= 5,
          userBox,
          oppBox,
        });
        return;
      }

      if (global.QBFullGame) global.QBFullGame.FullGameStorage.clear();
      const diffLabel = DIFFICULTIES[this.state.difficulty].label;
      const weatherTag =
        this.state.weatherMode !== 'off'
          ? `  •  ${WEATHER.MODES[this.state.weatherMode].label}`
          : '';
      const otTag = f.quarter >= 5 ? ' (OT)' : '';

      const outcomeTitle =
        f.playerScore > f.cpuScore
          ? 'VICTORY!'
          : f.playerScore < f.cpuScore
          ? 'DEFEAT'
          : 'FINAL — TIE';

      this.endTitleEl.textContent = outcomeTitle;
      this.endMetaEl.textContent = `FULL GAME${otTag}  •  ${diffLabel}${weatherTag}`;
      this.finalScoreEl.textContent = `${f.playerScore} – ${f.cpuScore}`;
      this.finalScoreMaxEl.textContent = 'YOU vs CPU';

      const passAttempts = this.state.turnScores.filter((t) => isPassAttemptType(t.type));
      const completions = passAttempts.filter((t) => t.type === 'COMPLETE');
      const ints = this.state.turnScores.filter((t) => t.type === 'INTERCEPTION').length;
      const compPct =
        passAttempts.length > 0
          ? Math.round((completions.length / passAttempts.length) * 100)
          : 0;
      const rushAtt = f.stats.playerRushAtt || 0;
      const rushYds = f.stats.playerRushYards || 0;
      const rushAvg = rushAtt > 0 ? (rushYds / rushAtt).toFixed(1) : '0.0';
      const puntAvg =
        f.stats.playerPunts > 0
          ? (f.stats.playerPuntYards / f.stats.playerPunts).toFixed(1)
          : '--';

      const stats = [
        { label: 'PASSING', value: `${completions.length}/${passAttempts.length} (${compPct}%)` },
        { label: 'PASS YDS', value: String(f.stats.playerPassYards) },
        { label: 'RUSHING', value: `${rushAtt} ATT • ${rushYds} YDS` },
        { label: 'RUSH AVG', value: `${rushAvg} YDS` },
        { label: 'TOTAL TDS', value: String(f.stats.playerTds) },
        { label: 'INTS', value: String(ints) },
        { label: 'FG', value: `${f.stats.playerFgMade}/${f.stats.playerFgAtt}` },
        { label: 'PAT / 2PT', value: `${f.stats.playerPatMade}/${f.stats.playerPatAtt} • ${f.stats.playerTwoPtMade}/${f.stats.playerTwoPtAtt}` },
        { label: 'PUNT AVG', value: puntAvg },
        { label: 'CPU YDS', value: `${f.stats.cpuYards} (${f.stats.cpuTds} TD)` },
      ];

      this.sessionStatsEl.innerHTML = '';
      for (const s of stats) {
        const cell = document.createElement('div');
        cell.className = 'stat-cell';
        cell.innerHTML = `<span class="stat-label">${s.label}</span><span class="stat-value">${s.value}</span>`;
        this.sessionStatsEl.appendChild(cell);
      }

      this.turnBreakdownEl.innerHTML = '';

      this.state.endScreenTimestamp = performance.now();
      this.playAgainBtn.disabled = true;
      this.endMenuBtn.disabled = true;
      if (this._endLockoutTimer) clearTimeout(this._endLockoutTimer);
      this._endLockoutTimer = setTimeout(() => {
        this._endLockoutTimer = null;
        this.playAgainBtn.disabled = false;
        this.endMenuBtn.disabled = false;
      }, GAME.END_SCREEN_LOCKOUT_MS);

      this.endOverlayEl.classList.remove('hidden');
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    global.qbGame = new PassingGame();
  });
})(window);
