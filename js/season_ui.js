(function (global) {
  'use strict';

  const SEASON_HUB_TABS = ['matchup', 'schedule', 'standings', 'stats', 'playoffs', 'trophies'];

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatRecord(r) {
    if (!r) return '0-0';
    return r.t > 0 ? `${r.w}-${r.l}-${r.t}` : `${r.w}-${r.l}`;
  }

  function gradeClass(grade) {
    if (!grade) return '';
    if (grade.startsWith('S')) return 's-grade-s';
    if (grade.startsWith('A')) return 's-grade-a';
    if (grade.startsWith('B')) return 's-grade-b';
    if (grade.startsWith('C')) return 's-grade-c';
    return 's-grade-d';
  }

  class SeasonUIController {
    constructor() {
      this.overlayEl = document.getElementById('season-overlay');
      this.rootEl = document.getElementById('season-root');
      this.activeSlotId = null;
      this.slotData = null;
      this.view = 'slots'; // slots | setup | setup_options | offseason_retirements | draft | draft_grade | hub | game_summary | wrapup | season_end
      this.hubTab = 'matchup';
      this.statsSubTab = 'team'; // team | league
      this.leagueStatCat = 'passing'; // passing | rushing | receiving | defense | kicking
      this.scheduleFilter = 'team'; // team | week
      this.scheduleWeekView = 1;
      this.setupState = {
        teamId: 'chi',
        difficulty: 'easy',
        quarterLengthMin: 10,
        useDraft: true,
      };
      this.draftState = null;
      this.draftTimer = null;
      this.pendingDraftReveal = null;
      this.lastWrapup = null;
      this.confirmDeleteSlot = null;
      this.onlineController = global.QBOnlineLeague
        ? new global.QBOnlineLeague.OnlineLeagueController({
            rootEl: this.rootEl,
            overlayEl: this.overlayEl,
            onBackToSolo: () => {
              this.closeToMainMenu();
            },
          })
        : null;
    }

    get League() {
      return global.QBSeasonLeague;
    }

    get Engine() {
      return global.QBSeasonEngine;
    }

    open() {
      if (!this.overlayEl || !this.rootEl) return;
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');
      this.overlayEl.classList.remove('hidden');
      this.confirmDeleteSlot = null;
      this.view = 'slots';
      this.render();
    }

    openOnlineLeagues() {
      if (!this.overlayEl || !this.rootEl || !this.onlineController) return;
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');
      this.overlayEl.classList.remove('hidden');
      this.onlineController.open();
    }

    openSlotDirect(slotId) {
      if (!this.overlayEl || !this.rootEl) return;
      const all = this.Engine.SeasonStorage.loadAll();
      const data = all && all[slotId];
      if (!data) {
        this.open();
        return;
      }
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');
      this.overlayEl.classList.remove('hidden');
      this.confirmDeleteSlot = null;
      this.activeSlotId = slotId;
      this.slotData = data;
      if (data.activeSeason) {
        this.hubTab = 'matchup';
        this.view = 'hub';
      } else if (data.offseason) {
        this.view = 'offseason_retirements';
      } else {
        this.view = 'slots';
      }
      this.render();
    }

    openOnlineWithCode(code) {
      if (!this.overlayEl || !this.rootEl || !this.onlineController) return;
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');
      this.overlayEl.classList.remove('hidden');
      this.onlineController.openWithCode(code);
    }

    openOnlineLeagueById(leagueId) {
      if (!this.overlayEl || !this.rootEl || !this.onlineController) return;
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');
      this.overlayEl.classList.remove('hidden');
      this.onlineController.openLeagueDirect(leagueId);
    }

    closeToMainMenu() {
      this._stopDraftTimer();
      if (this.overlayEl) this.overlayEl.classList.add('hidden');
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.remove('hidden');
      if (global.qbGame && typeof global.qbGame._refreshHomeHub === 'function') {
        global.qbGame._refreshHomeHub();
      }
    }

    _stopDraftTimer() {
      if (this.draftTimer) {
        clearTimeout(this.draftTimer);
        this.draftTimer = null;
      }
    }

    _saveCurrentSlot() {
      if (!this.activeSlotId || !this.slotData) return;
      this.Engine.SeasonStorage.saveSlot(this.activeSlotId, this.slotData);
    }

    render() {
      if (!this.rootEl) return;
      if (this.view === 'slots') this._renderSlots();
      else if (this.view === 'setup') this._renderSetup();
      else if (this.view === 'setup_options') this._renderSetupOptions();
      else if (this.view === 'offseason_retirements') this._renderOffseasonRetirements();
      else if (this.view === 'draft') this._renderDraft();
      else if (this.view === 'draft_grade') this._renderDraftGrade();
      else if (this.view === 'hub') this._renderHub();
      else if (this.view === 'game_summary') this._renderGameSummary();
      else if (this.view === 'wrapup') this._renderWrapup();
      else if (this.view === 'season_end') this._renderSeasonEnd();
    }

    // =========================================================================
    // 1. SAVE SLOTS SCREEN (3 slots + Trophy Case + Delete Save)
    // =========================================================================
    _renderSlots() {
      const slots = this.Engine.SeasonStorage.loadAll();
      const cardsHtml = this.Engine.SLOT_IDS.map((slotId, idx) => {
        const s = slots[slotId];
        const active = s.activeSeason;
        const trophies = s.trophyCase || [];
        const owls = trophies.filter((t) => t.wonSuperbOwl).length;
        const isConfirming = this.confirmDeleteSlot === slotId;

        let bodyHtml = `<div class="season-slot-empty">Empty Save Slot — Start a new 16-team Midwest League season.</div>`;
        const off = s.offseason;
        if (active) {
          const team = this.League.getTeam(active.userTeamId);
          const rows = this.Engine.computeStandings(active.schedule);
          const rec = formatRecord(rows[active.userTeamId]);
          const stageLabel =
            active.phase === 'playoffs'
              ? `PLAYOFFS • ${this._roundName(active.playoffs.round)}`
              : `WEEK ${active.currentWeek} OF 16`;
          const inProgTag = active.inProgressGame ? ' • IN-GAME' : '';
          bodyHtml = `
            <div class="season-slot-active">
              <div class="season-slot-logo">${this.League.getTeamLogoSvg(team.id, 46)}</div>
              <div class="season-slot-meta">
                <div class="season-slot-team">${escapeHtml(team.fullName)}</div>
                <div class="season-slot-sub">${stageLabel} • ${rec} • ${active.quarterLengthMin}m QTR • ${active.difficulty.toUpperCase()}${inProgTag}</div>
              </div>
            </div>`;
        } else if (off) {
          const team = this.League.getTeam(off.userTeamId);
          bodyHtml = `
            <div class="season-slot-active">
              <div class="season-slot-logo">${this.League.getTeamLogoSvg(team.id, 46)}</div>
              <div class="season-slot-meta">
                <div class="season-slot-team">${escapeHtml(team.fullName)}</div>
                <div class="season-slot-sub">OFFSEASON READY • SEASON ${off.nextSeasonNumber} RETIREMENTS &amp; 4-RD DRAFT</div>
              </div>
            </div>`;
        }

        const trophyTag =
          trophies.length > 0
            ? `<span class="season-pill gold">🏆 ${owls} SUPERB OWL${owls === 1 ? '' : 'S'} • ${trophies.length} SEASON${trophies.length === 1 ? '' : 'S'}</span>`
            : `<span class="season-pill">NO TROPHIES YET</span>`;

        const actionsHtml = isConfirming
          ? `
            <div class="season-confirm-row">
              <span class="season-confirm-text">Delete Slot ${idx + 1} (season &amp; trophies)?</span>
              <button class="season-btn danger" data-action="confirm-delete" data-slot="${slotId}">YES, DELETE</button>
              <button class="season-btn" data-action="cancel-delete">CANCEL</button>
            </div>`
          : `
            <div class="season-slot-actions">
              ${
                active
                  ? `<button class="season-btn primary" data-action="resume-slot" data-slot="${slotId}">RESUME SEASON</button>`
                  : off
                  ? `<button class="season-btn primary" data-action="resume-offseason" data-slot="${slotId}">CONTINUE OFFSEASON (S${off.nextSeasonNumber})</button>
                     <button class="season-btn" data-action="new-slot" data-slot="${slotId}">NEW FRANCHISE</button>`
                  : `<button class="season-btn primary" data-action="new-slot" data-slot="${slotId}">START NEW SEASON</button>`
              }
              ${
                active || off || trophies.length > 0
                  ? `<button class="season-btn danger-outline" data-action="ask-delete" data-slot="${slotId}">DELETE SAVE</button>`
                  : ''
              }
            </div>`;

        return `
          <div class="season-slot-card">
            <div class="season-slot-head">
              <span class="season-slot-num">SAVE SLOT ${idx + 1}</span>
              ${trophyTag}
            </div>
            ${bodyHtml}
            ${actionsHtml}
          </div>`;
      }).join('');

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">MIDWEST FOOTBALL LEAGUE</div>
            <h2 class="season-heading">SEASON MODE</h2>
          </div>
          <button class="hud-btn menu-back-btn" data-action="back-main">← HOME</button>
        </div>
        <p class="season-intro">16 original Midwest teams • Optional 8-round snake draft • 16-week schedule • 12-team playoffs &amp; the Superb Owl in Santa Fe.</p>
        <div class="season-slot-list">${cardsHtml}</div>
      `;

      this.rootEl.querySelectorAll('[data-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.action;
          const slotId = btn.dataset.slot;
          if (act === 'back-main') {
            this.closeToMainMenu();
          } else if (act === 'open-online') {
            if (this.onlineController) this.onlineController.open();
          } else if (act === 'resume-slot') {
            const all = this.Engine.SeasonStorage.loadAll();
            this.activeSlotId = slotId;
            this.slotData = all[slotId];
            this.hubTab = 'matchup';
            this.view = 'hub';
            this.render();
          } else if (act === 'resume-offseason') {
            const all = this.Engine.SeasonStorage.loadAll();
            this.activeSlotId = slotId;
            this.slotData = all[slotId];
            this.view = 'offseason_retirements';
            this.render();
          } else if (act === 'new-slot') {
            const all = this.Engine.SeasonStorage.loadAll();
            this.activeSlotId = slotId;
            this.slotData = all[slotId];
            this.view = 'setup';
            this.render();
          } else if (act === 'ask-delete') {
            this.confirmDeleteSlot = slotId;
            this.render();
          } else if (act === 'cancel-delete') {
            this.confirmDeleteSlot = null;
            this.render();
          } else if (act === 'confirm-delete') {
            this.Engine.SeasonStorage.deleteSlot(slotId);
            this.confirmDeleteSlot = null;
            this.render();
          }
        });
      });
    }

    // =========================================================================
    // 2. SEASON SETUP — STEP 1: CHOOSE YOUR FRANCHISE
    // =========================================================================
    _renderSetup() {
      const st = this.setupState;
      const confHtml = this.League.CONFERENCES.map((conf) => {
        const divsHtml = conf.divisions
          .map((div) => {
            const teams = this.League.TEAMS.filter((t) => t.division === div.id);
            const cards = teams
              .map((t) => {
                const sel = st.teamId === t.id ? 'selected' : '';
                return `
                  <button type="button" class="season-team-pick ${sel}" data-team="${t.id}" style="--team-primary:${t.primary}">
                    ${this.League.getTeamLogoSvg(t.id, 34)}
                    <div class="season-team-pick-info">
                      <span class="season-team-pick-city">${escapeHtml(t.city)}</span>
                      <span class="season-team-pick-name">${escapeHtml(t.name)}</span>
                    </div>
                    ${t.dome ? '<span class="season-dome-tag">DOME</span>' : ''}
                  </button>`;
              })
              .join('');
            return `
              <div class="season-div-block">
                <div class="season-div-title">${escapeHtml(div.shortName)}</div>
                <div class="season-team-grid">${cards}</div>
              </div>`;
          })
          .join('');
        return `
          <div class="season-conf-block">
            <div class="season-conf-title" style="color:${conf.color}">${escapeHtml(conf.name)}</div>
            <div class="season-divs-pair">${divsHtml}</div>
          </div>`;
      }).join('');

      const selTeam = this.League.getTeam(st.teamId);

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">NEW SEASON • STEP 1 OF 2</div>
            <h2 class="season-heading">CHOOSE YOUR FRANCHISE</h2>
          </div>
          <button class="hud-btn menu-back-btn" data-action="back-slots">← BACK</button>
        </div>

        <div class="season-setup-scroll">
          ${confHtml}
        </div>

        <div class="season-footer-bar">
          <div class="season-selected-preview">
            ${this.League.getTeamLogoSvg(selTeam.id, 32)}
            <span><strong>${escapeHtml(selTeam.fullName)}</strong>${selTeam.dome ? ' • DOME' : ''}</span>
          </div>
          <button type="button" class="season-btn primary" data-action="next-options">
            NEXT: SETTINGS →
          </button>
        </div>
      `;

      this.rootEl.querySelectorAll('[data-team]').forEach((b) =>
        b.addEventListener('click', () => {
          this.setupState.teamId = b.dataset.team;
          this.render();
        })
      );
      this.rootEl.querySelector('[data-action="back-slots"]').addEventListener('click', () => {
        this.view = 'slots';
        this.render();
      });
      this.rootEl.querySelector('[data-action="next-options"]').addEventListener('click', () => {
        this.view = 'setup_options';
        this.render();
      });
    }

    // =========================================================================
    // 2b. SEASON SETUP — STEP 2: DIFFICULTY, QUARTER LENGTH & ROSTER MODE
    // =========================================================================
    _renderSetupOptions() {
      const st = this.setupState;
      const selTeam = this.League.getTeam(st.teamId);
      const diffs = [
        { id: 'easy', label: 'EASY' },
        { id: 'medium', label: 'MEDIUM' },
        { id: 'hard', label: 'HARD' },
      ];
      const qLens = [5, 10, 15];

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">NEW SEASON • STEP 2 OF 2</div>
            <h2 class="season-heading">SEASON SETTINGS</h2>
          </div>
          <button class="hud-btn menu-back-btn" data-action="back-franchise">← TEAM</button>
        </div>

        <div class="season-setup-scroll">
          <div class="season-chosen-banner" style="--team-primary:${selTeam.primary}">
            ${this.League.getTeamLogoSvg(selTeam.id, 52)}
            <div>
              <div class="season-slot-team">${escapeHtml(selTeam.fullName)}</div>
              <div class="season-slot-sub">${escapeHtml(selTeam.stadium)}${selTeam.dome ? ' • INDOOR DOME' : ' • OUTDOOR STADIUM'}</div>
            </div>
          </div>

          <div class="season-options-stack">
            <div class="season-opt-card">
              <div class="menu-label">DIFFICULTY</div>
              <div class="season-seg-group">
                ${diffs
                  .map(
                    (d) =>
                      `<button type="button" class="season-seg-btn ${st.difficulty === d.id ? 'active' : ''}" data-diff="${d.id}">${d.label}</button>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="season-opt-card">
              <div class="menu-label">QUARTER LENGTH (SYNCED WITH CPU SIMS)</div>
              <div class="season-seg-group">
                ${qLens
                  .map(
                    (m) =>
                      `<button type="button" class="season-seg-btn ${st.quarterLengthMin === m ? 'active' : ''}" data-qlen="${m}">${m} MIN</button>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="season-opt-card">
              <div class="menu-label">ROSTER CREATION</div>
              <div class="season-seg-group">
                <button type="button" class="season-seg-btn ${st.useDraft ? 'active' : ''}" data-draft="1">8-ROUND SNAKE DRAFT</button>
                <button type="button" class="season-seg-btn ${!st.useDraft ? 'active' : ''}" data-draft="0">RANDOMIZED ROSTERS</button>
              </div>
            </div>
          </div>
        </div>

        <div class="season-footer-bar">
          <button type="button" class="season-btn" data-action="back-franchise">← CHANGE TEAM</button>
          <button type="button" class="season-btn primary" data-action="begin-season">
            ${st.useDraft ? 'ENTER DRAFT ROOM →' : 'GENERATE SEASON →'}
          </button>
        </div>
      `;

      this.rootEl.querySelectorAll('[data-diff]').forEach((b) =>
        b.addEventListener('click', () => {
          this.setupState.difficulty = b.dataset.diff;
          this.render();
        })
      );
      this.rootEl.querySelectorAll('[data-qlen]').forEach((b) =>
        b.addEventListener('click', () => {
          this.setupState.quarterLengthMin = Number(b.dataset.qlen);
          this.render();
        })
      );
      this.rootEl.querySelectorAll('[data-draft]').forEach((b) =>
        b.addEventListener('click', () => {
          this.setupState.useDraft = b.dataset.draft === '1';
          this.render();
        })
      );
      this.rootEl.querySelectorAll('[data-action="back-franchise"]').forEach((b) =>
        b.addEventListener('click', () => {
          this.view = 'setup';
          this.render();
        })
      );
      this.rootEl.querySelector('[data-action="begin-season"]').addEventListener('click', () => {
        const teamIds = this.League.TEAMS.map((t) => t.id);
        if (this.setupState.useDraft) {
          this.draftState = this.Engine.createDraftState(teamIds, this.setupState.teamId);
          this.view = 'draft';
          this.render();
          this._pumpCpuDraftPicks();
        } else {
          const rosters = this.Engine.generateRandomizedRosters(teamIds);
          this._finalizeNewSeason(rosters);
        }
      });
    }

    // =========================================================================
    // 2c. OFFSEASON RETIREMENTS CONFIRMATION SCREEN (DYNASTY LOOP)
    // =========================================================================
    _renderOffseasonRetirements() {
      const off = this.slotData && this.slotData.offseason;
      if (!off) {
        this.view = 'slots';
        this.render();
        return;
      }

      const userTeam = this.League.getTeam(off.userTeamId);
      const myRet = (off.retirements && off.retirements.retired[off.userTeamId]) || [];
      const needCounts = (off.retirements && off.retirements.leagueNeedCounts) || {};
      const pickSlotNum = off.draftOrder.indexOf(off.userTeamId) + 1;

      const myRetCards = myRet
        .map((item) => {
          const posMeta = this.Engine.POSITIONS.find((p) => p.id === item.posId) || { label: item.posId, short: item.posId };
          const prev = item.prev;
          const archText =
            prev && prev.archetype && this.Engine.QB_ARCHETYPES[prev.archetype]
              ? ` • ${this.Engine.QB_ARCHETYPES[prev.archetype].label}`
              : '';
          return `
            <div class="retire-card">
              <div class="retire-pos-badge">${posMeta.short}</div>
              <div class="retire-info">
                <div class="retire-title">${escapeHtml(posMeta.label)} RETIRED</div>
                <div class="retire-sub">Former Starter: ${
                  prev
                    ? `<span class="draft-grade-mini ${gradeClass(prev.grade)}">${prev.grade} (#${prev.rank})</span>${archText}`
                    : 'Starter'
                }</div>
              </div>
              <span class="draft-tag bust">VACANT GAP</span>
            </div>`;
        })
        .join('');

      const demandChips = this.Engine.POSITIONS.map((p) => {
        const cnt = needCounts[p.id] || 0;
        return `<div class="retire-demand-chip ${cnt >= 4 ? 'hot' : ''}"><span>${p.short}</span><strong>${cnt}</strong></div>`;
      }).join('');

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">SEASON ${off.nextSeasonNumber} OFFSEASON</div>
            <h2 class="season-heading">PLAYER GROUP RETIREMENTS</h2>
          </div>
          <button class="hud-btn menu-back-btn" data-action="back-slots">← SAVE &amp; EXIT</button>
        </div>

        <div class="season-setup-scroll">
          <div class="season-chosen-banner" style="--team-primary:${userTeam.primary}">
            ${this.League.getTeamLogoSvg(userTeam.id, 50)}
            <div>
              <div class="season-slot-team">${escapeHtml(userTeam.fullName)}</div>
              <div class="season-slot-sub">OFFSEASON DRAFT POSITION: <strong>#${pickSlotNum} OF 16</strong> (4 ROUNDS • REVERSE STANDINGS • NO SNAKE)</div>
            </div>
          </div>

          <p class="season-intro">Two of your position groups have randomly retired after the season. You must fill both vacant positions in the 4-round Offseason Draft, and you can use your remaining picks to try to upgrade other groups!</p>

          <div class="menu-label">YOUR RETIRING POSITION GROUPS</div>
          <div class="retire-cards-list">${myRetCards}</div>

          <div class="menu-label" style="margin-top:14px;">LEAGUE-WIDE RETIREMENT DEMAND (TEAMS WITH VACANT GAPS)</div>
          <div class="retire-demand-grid">${demandChips}</div>
        </div>

        <div class="season-footer-bar">
          <span class="season-intro" style="margin:0;">≤ 6 S-tier stars available across all 8 positions</span>
          <button type="button" class="season-btn primary" data-action="confirm-retirements">CONFIRM &amp; ENTER 4-RD DRAFT →</button>
        </div>
      `;

      this.rootEl.querySelector('[data-action="back-slots"]').addEventListener('click', () => {
        this._saveCurrentSlot();
        this.view = 'slots';
        this.render();
      });

      this.rootEl.querySelector('[data-action="confirm-retirements"]').addEventListener('click', () => {
        this.draftState = this.Engine.createOffseasonDraftState(
          off.retirements.rosters,
          off.draftOrder,
          off.userTeamId
        );
        this.view = 'draft';
        this.render();
        this._pumpCpuDraftPicks();
      });
    }

    // =========================================================================
    // 3. LIVE SNAKE / OFFSEASON DRAFT ROOM
    // =========================================================================
    _pumpCpuDraftPicks() {
      this._stopDraftTimer();
      const d = this.draftState;
      if (!d || d.completed) {
        if (d && d.completed) {
          this.view = 'draft_grade';
          this.render();
        }
        return;
      }
      const slot = d.pickOrder[d.currentPickIdx];
      if (slot.teamId === d.userTeamId) {
        return; // Wait for user click
      }
      this.draftTimer = setTimeout(() => {
        const posId = this.Engine.pickCpuPosition(d, slot.teamId);
        this.Engine.makeDraftPick(d, posId);
        if (d.completed) {
          this.view = 'draft_grade';
          this.render();
        } else {
          this.render();
          this._pumpCpuDraftPicks();
        }
      }, 75);
    }

    _renderDraft() {
      const d = this.draftState;
      if (!d) return;
      const isOff = Boolean(d.isOffseason);
      const totalRounds = d.totalRounds || 8;
      const totalPicks = d.pickOrder.length;
      const curSlot = d.pickOrder[d.currentPickIdx] || d.pickOrder[d.pickOrder.length - 1];
      const onClockTeam = this.League.getTeam(curSlot.teamId);
      const isUserTurn = !d.completed && !this.pendingDraftReveal && curSlot.teamId === d.userTeamId;
      const userRoster = d.rosters[d.userTeamId];
      const userTeam = this.League.getTeam(d.userTeamId);

      const allowedSet = new Set(
        this.Engine.getAllowedPositionsForPick(d, d.userTeamId).map((p) => p.id)
      );
      const userGaps = this.Engine.POSITIONS.filter((p) => !userRoster[p.id]).length;
      const roundsLeft = totalRounds - curSlot.round + 1;
      const forcedGapFill = isOff && userGaps > 0 && userGaps >= roundsLeft;

      const posCards = this.Engine.POSITIONS.map((p) => {
        const current = userRoster[p.id];
        const pool = d.pools[p.id];
        const bestLeft = pool.length > 0 ? pool[0] : null;
        const bestLeftLabel = bestLeft !== null ? `${this.Engine.rankToGrade(bestLeft)} (#${bestLeft})` : '--';
        const canPick = isUserTurn && allowedSet.has(p.id) && bestLeft !== null;

        if (!isOff && current) {
          const tagHtml = current.tag
            ? `<span class="draft-tag ${current.tag.includes('BUST') ? 'bust' : 'steal'}">${current.tag}</span>`
            : '';
          const archHtml = current.archetype
            ? `<span class="draft-arch">${this.Engine.QB_ARCHETYPES[current.archetype].label}</span>`
            : '';
          return `
            <div class="draft-pos-card picked">
              <div class="draft-pos-top">
                <span class="draft-pos-id">${p.short}</span>
                <span class="draft-grade-badge ${gradeClass(current.grade)}">${current.grade} (#${current.rank})</span>
              </div>
              <div class="draft-pos-label">${p.label}</div>
              <div class="draft-pos-tags">${archHtml}${tagHtml}</div>
            </div>`;
        }

        if (isOff && current) {
          const archHtml = current.archetype
            ? `<span class="draft-arch">${this.Engine.QB_ARCHETYPES[current.archetype].label}</span>`
            : '';
          const statusTag =
            current.offseasonStatus === 'upgraded'
              ? `<span class="draft-tag steal">UPGRADED!</span>`
              : current.offseasonStatus === 'filled_gap'
              ? `<span class="draft-tag steal">ROOKIE</span>`
              : '';
          const hint = canPick
            ? `CLICK TO TRY UPGRADE • BEST LEFT: ${bestLeftLabel}`
            : forcedGapFill
            ? 'MUST FILL VACANT GAP FIRST'
            : `BEST LEFT: ${bestLeftLabel}`;
          return `
            <button type="button" class="draft-pos-card picked ${canPick ? 'upgradeable clickable' : 'locked'}" data-pick-pos="${p.id}" ${canPick ? '' : 'disabled'}>
              <div class="draft-pos-top">
                <span class="draft-pos-id">${p.short}</span>
                <span class="draft-grade-badge ${gradeClass(current.grade)}">${current.grade} (#${current.rank})</span>
              </div>
              <div class="draft-pos-label">${p.label} ${archHtml}${statusTag}</div>
              <div class="draft-pos-hint">${hint}</div>
            </button>`;
        }

        // Vacant position (either inaugural draft or offseason retired gap)
        const clickable = canPick ? 'clickable' : 'disabled';
        const vacantCls = isOff ? 'vacant-gap' : '';
        return `
          <button type="button" class="draft-pos-card available ${vacantCls} ${clickable}" data-pick-pos="${p.id}" ${canPick ? '' : 'disabled'}>
            <div class="draft-pos-top">
              <span class="draft-pos-id">${p.short}${isOff ? ' <span class="draft-tag bust">GAP</span>' : ''}</span>
              <span class="draft-best-left">BEST LEFT: ${bestLeftLabel}</span>
            </div>
            <div class="draft-pos-label">${p.label}</div>
            <div class="draft-pos-hint">${canPick ? 'CLICK TO DRAFT (50% best • 25% 2nd)' : `${pool.length} left in pool`}</div>
          </button>`;
      }).join('');

      const recent = d.history.slice(-14).reverse();
      const tickerHtml =
        recent.length === 0
          ? `<div class="draft-ticker-empty">Draft starting...</div>`
          : recent
              .map((h) => {
                const t = this.League.getTeam(h.teamId);
                const isMe = h.teamId === d.userTeamId;
                const outBadge =
                  h.outcome === 'upgraded'
                    ? `<span class="draft-tag steal">UPGRADE</span>`
                    : h.outcome === 'kept_incumbent'
                    ? `<span class="draft-arch">KEPT #${h.prevRank}</span>`
                    : h.tag
                    ? `<span class="draft-tag ${h.tag.includes('BUST') ? 'bust' : 'steal'}">${h.tag}</span>`
                    : '';
                return `
                  <div class="draft-ticker-row ${isMe ? 'me' : ''}">
                    <span class="draft-pick-num">#${h.overall}</span>
                    ${this.League.getTeamLogoSvg(t.id, 20)}
                    <span class="draft-pick-team">${t.abbr}</span>
                    <span class="draft-pick-pos">${h.posId}</span>
                    <span class="draft-grade-mini ${gradeClass(h.grade)}">${h.grade} (#${h.rank})</span>
                    ${outBadge}
                  </div>`;
              })
              .join('');

      let revealModalHtml = '';
      if (this.pendingDraftReveal) {
        const rev = this.pendingDraftReveal;
        const posMeta = this.Engine.POSITIONS.find((p) => p.id === rev.posId) || { label: rev.posId, short: rev.posId };
        const archMeta = rev.archetype ? this.Engine.QB_ARCHETYPES[rev.archetype] : null;
        const tagBanner = rev.tag
          ? `<div class="draft-reveal-tag ${rev.tag.includes('BUST') ? 'bust' : 'steal'}">${rev.tag}</div>`
          : '';
        const archLine = archMeta
          ? `<div class="draft-reveal-arch">ARCHETYPE: <strong>${archMeta.label.toUpperCase()}</strong></div>`
          : '';
        let outcomeLine = '';
        if (isOff) {
          if (rev.outcome === 'upgraded') {
            outcomeLine = `<div class="draft-reveal-outcome upgrade">UPGRADE! REPLACED ${rev.prevGrade} (#${rev.prevRank}) → ${rev.grade} (#${rev.rank})</div>`;
          } else if (rev.outcome === 'kept_incumbent') {
            outcomeLine = `<div class="draft-reveal-outcome kept">KEPT INCUMBENT ${rev.prevGrade} (#${rev.prevRank}) — ROOKIE WAS NOT AN UPGRADE</div>`;
          } else {
            outcomeLine = `<div class="draft-reveal-outcome upgrade">VACANT GAP FILLED!</div>`;
          }
        }
        revealModalHtml = `
          <div class="draft-reveal-backdrop" role="dialog" aria-modal="true" aria-label="Draft Pick Reveal">
            <div class="draft-reveal-card">
              <div class="season-kicker">ROUND ${rev.round} • PICK #${rev.overall}</div>
              <div class="draft-reveal-team">
                ${this.League.getTeamLogoSvg(userTeam.id, 44)}
                <span>${escapeHtml(userTeam.fullName)}</span>
              </div>
              <div class="draft-reveal-pos">${escapeHtml(posMeta.label)}</div>
              <div class="draft-reveal-grade-row">
                <span class="draft-reveal-grade ${gradeClass(rev.grade)}">${rev.grade}</span>
                <span class="draft-reveal-rank">RANK #${rev.rank} OF 16</span>
              </div>
              ${archLine}
              ${outcomeLine}
              ${tagBanner}
              <button type="button" class="season-btn primary big" data-action="dismiss-reveal">
                ${d.completed ? 'VIEW DRAFT REPORT CARD →' : 'CONTINUE DRAFT →'}
              </button>
            </div>
          </div>`;
      }

      const forcedBanner = forcedGapFill
        ? `<div class="draft-forced-banner">REQUIRED PICK: You have ${userGaps} vacant position${userGaps === 1 ? '' : 's'} left with ${roundsLeft} round${roundsLeft === 1 ? '' : 's'} remaining — you must fill a GAP!</div>`
        : '';

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">${isOff ? 'OFFSEASON DRAFT (NO SNAKE) • ' : ''}ROUND ${curSlot.round} OF ${totalRounds} • PICK #${curSlot.overall} OF ${totalPicks}</div>
            <h2 class="season-heading">${isUserTurn ? 'YOU ARE ON THE CLOCK!' : this.pendingDraftReveal ? 'PICK ANNOUNCED!' : `${escapeHtml(onClockTeam.fullName)} PICKING...`}</h2>
          </div>
          <div class="season-top-actions">
            <button class="season-btn" data-action="auto-draft">AUTO-DRAFT REST</button>
            <button class="hud-btn menu-back-btn" data-action="cancel-draft">${isOff ? '← BACK' : '← CANCEL'}</button>
          </div>
        </div>

        ${forcedBanner}

        <div class="draft-layout">
          <div class="draft-my-board">
            <div class="draft-board-head">
              ${this.League.getTeamLogoSvg(userTeam.id, 30)}
              <span><strong>${escapeHtml(userTeam.fullName)}</strong> — YOUR ROSTER${isOff ? ` (${userGaps} GAP${userGaps === 1 ? '' : 'S'} LEFT)` : ''}</span>
            </div>
            <div class="draft-pos-grid">${posCards}</div>
          </div>

          <div class="draft-ticker-panel">
            <div class="menu-label">RECENT PICKS</div>
            <div class="draft-ticker-list">${tickerHtml}</div>
          </div>
        </div>
        ${revealModalHtml}
      `;

      this.rootEl.querySelectorAll('[data-pick-pos]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!isUserTurn) return;
          this._stopDraftTimer();
          const rec = this.Engine.makeDraftPick(d, btn.dataset.pickPos);
          if (!rec) return;
          this.pendingDraftReveal = rec;
          this.render();
        });
      });

      const dismissBtn = this.rootEl.querySelector('[data-action="dismiss-reveal"]');
      if (dismissBtn) {
        dismissBtn.addEventListener('click', () => {
          this.pendingDraftReveal = null;
          if (d.completed) {
            this.view = 'draft_grade';
            this.render();
          } else {
            this.render();
            this._pumpCpuDraftPicks();
          }
        });
      }

      this.rootEl.querySelector('[data-action="auto-draft"]').addEventListener('click', () => {
        this._stopDraftTimer();
        this.pendingDraftReveal = null;
        this.Engine.autoCompleteDraft(d);
        this.view = 'draft_grade';
        this.render();
      });

      this.rootEl.querySelector('[data-action="cancel-draft"]').addEventListener('click', () => {
        this._stopDraftTimer();
        this.pendingDraftReveal = null;
        this.view = isOff ? 'offseason_retirements' : 'setup_options';
        this.render();
      });
    }

    // =========================================================================
    // 3b. POST-DRAFT GRADE & POWER RANKINGS SCREEN (with Re-Draft option!)
    // =========================================================================
    _renderDraftGrade() {
      const d = this.draftState;
      const userTeam = this.League.getTeam(d.userTeamId);
      const userRoster = d.rosters[d.userTeamId];

      const powerList = this.League.TEAMS.map((t) => {
        const r = d.rosters[t.id];
        let sum = 0;
        for (const p of this.Engine.POSITIONS) sum += r[p.id].rank;
        const avg = sum / this.Engine.POSITIONS.length;
        return {
          team: t,
          ovr: this.Engine.computeTeamOverall(r),
          off: this.Engine.computeSideOverall(r, 'OFF'),
          def: this.Engine.computeSideOverall(r, 'DEF'),
          avg,
          grade: this.Engine.avgRankToDraftGrade(avg),
        };
      }).sort((a, b) => a.avg - b.avg);

      const myRankIdx = powerList.findIndex((p) => p.team.id === userTeam.id);
      const myPower = powerList[myRankIdx];

      const isOff = Boolean(d.isOffseason);
      const rosterHtml = this.Engine.POSITIONS.map((p) => {
        const g = userRoster[p.id];
        const statusTag =
          g.offseasonStatus === 'upgraded'
            ? `<span class="draft-tag steal">UPGRADED!</span>`
            : g.offseasonStatus === 'filled_gap'
            ? `<span class="draft-tag steal">ROOKIE</span>`
            : g.tag
            ? `<span class="draft-tag ${g.tag.includes('BUST') ? 'bust' : 'steal'}">${g.tag}</span>`
            : '';
        const arch = g.archetype
          ? ` • ${this.Engine.QB_ARCHETYPES[g.archetype].label}`
          : '';
        return `
          <div class="grade-pos-row">
            <span class="grade-pos-name">${p.short} <small>${p.label}${arch}</small></span>
            <span class="grade-pos-right">${statusTag} <span class="draft-grade-badge ${gradeClass(g.grade)}">${g.grade} (#${g.rank})</span></span>
          </div>`;
      }).join('');

      const rankRows = powerList
        .map(
          (p, i) => `
          <tr class="${p.team.id === userTeam.id ? 'highlight-me' : ''}">
            <td>#${i + 1}</td>
            <td class="team-cell">${this.League.getTeamLogoSvg(p.team.id, 22)} ${escapeHtml(p.team.fullName)}</td>
            <td>${p.off}</td>
            <td>${p.def}</td>
            <td><strong>${p.ovr}</strong></td>
            <td><span class="draft-grade-mini ${gradeClass(p.grade)}">${p.grade}</span></td>
          </tr>`
        )
        .join('');

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">DRAFT COMPLETE</div>
            <h2 class="season-heading">DRAFT REPORT CARD</h2>
          </div>
          <div class="season-top-actions">
            ${isOff ? '' : '<button class="season-btn" data-action="redraft">RE-DRAFT</button>'}
            <button class="season-btn primary" data-action="start-season">${isOff ? `START SEASON ${this.slotData.offseason ? this.slotData.offseason.nextSeasonNumber : ''} →` : 'START SEASON →'}</button>
          </div>
        </div>

        <div class="grade-hero">
          ${this.League.getTeamLogoSvg(userTeam.id, 60)}
          <div class="grade-hero-info">
            <div class="grade-hero-team">${escapeHtml(userTeam.fullName)}</div>
            <div class="grade-hero-sub">POWER RANKING: <strong>#${myRankIdx + 1} OF 16</strong> • OVR ${myPower.ovr} (OFF ${myPower.off} / DEF ${myPower.def})</div>
          </div>
          <div class="grade-big-letter ${gradeClass(myPower.grade)}">${myPower.grade}</div>
        </div>

        <div class="grade-columns">
          <div class="grade-col">
            <div class="menu-label">YOUR DRAFTED GROUPS</div>
            <div class="grade-pos-list">${rosterHtml}</div>
          </div>
          <div class="grade-col">
            <div class="menu-label">PRESEASON POWER RANKINGS</div>
            <div class="season-table-wrap compact">
              <table class="season-table">
                <thead><tr><th>RK</th><th>TEAM</th><th>OFF</th><th>DEF</th><th>OVR</th><th>GRD</th></tr></thead>
                <tbody>${rankRows}</tbody>
              </table>
            </div>
          </div>
        </div>
      `;

      const redraftBtn = this.rootEl.querySelector('[data-action="redraft"]');
      if (redraftBtn) {
        redraftBtn.addEventListener('click', () => {
          const teamIds = this.League.TEAMS.map((t) => t.id);
          this.draftState = this.Engine.createDraftState(teamIds, this.setupState.teamId);
          this.view = 'draft';
          this.render();
          this._pumpCpuDraftPicks();
        });
      }

      this.rootEl.querySelector('[data-action="start-season"]').addEventListener('click', () => {
        if (isOff && this.slotData && this.slotData.offseason) {
          const off = this.slotData.offseason;
          this.setupState.teamId = off.userTeamId;
          this.setupState.difficulty = off.difficulty;
          this.setupState.quarterLengthMin = off.quarterLengthMin;
          this.slotData.offseason = null;
        }
        this._finalizeNewSeason(d.rosters);
      });
    }

    _finalizeNewSeason(rosters) {
      const seasonNumber = (this.slotData.trophyCase ? this.slotData.trophyCase.length : 0) + 1;
      const stats = {};
      for (const t of this.League.TEAMS) {
        stats[t.id] = this.Engine.createEmptyTeamStats();
      }
      this.slotData.activeSeason = {
        seasonNumber,
        userTeamId: this.setupState.teamId,
        difficulty: this.setupState.difficulty,
        quarterLengthMin: this.setupState.quarterLengthMin,
        rosters,
        schedule: this.League.generateSchedule(),
        stats,
        currentWeek: 1,
        phase: 'regular', // regular | playoffs | complete
        playoffs: null,
      };
      this._saveCurrentSlot();
      this.hubTab = 'matchup';
      this.scheduleWeekView = 1;
      this.view = 'hub';
      this.render();
    }

    // =========================================================================
    // 4. SEASON HUB (Matchup / Schedule / Standings / Stats / Playoffs / Trophies)
    // =========================================================================
    _roundName(r) {
      if (r === 1) return 'WILD CARD';
      if (r === 2) return 'DIVISIONAL';
      if (r === 3) return 'CONF CHAMPIONSHIPS';
      return 'SUPERB OWL (SANTA FE)';
    }

    _getCurrentUserGame(season) {
      if (season.phase === 'regular') {
        const wk = season.schedule[season.currentWeek - 1];
        if (!wk) return null;
        return wk.games.find(
          (g) => !g.played && (g.home === season.userTeamId || g.away === season.userTeamId)
        );
      }
      if (season.phase === 'playoffs' && season.playoffs) {
        const games = season.playoffs.rounds[season.playoffs.round] || [];
        return games.find(
          (g) => !g.played && (g.home === season.userTeamId || g.away === season.userTeamId)
        );
      }
      return null;
    }

    _renderHub() {
      const season = this.slotData && this.slotData.activeSeason;
      if (!season) {
        this.view = 'slots';
        this.render();
        return;
      }

      const userTeam = this.League.getTeam(season.userTeamId);
      const standings = this.Engine.computeStandings(season.schedule);
      const myRec = formatRecord(standings[season.userTeamId]);
      const stageBadge =
        season.phase === 'playoffs'
          ? `PLAYOFFS • ${this._roundName(season.playoffs.round)}`
          : `SEASON ${season.seasonNumber} • WEEK ${season.currentWeek} OF 16`;

      const tabsHtml = [
        { id: 'matchup', label: 'NEXT GAME' },
        { id: 'schedule', label: 'SCHEDULE' },
        { id: 'standings', label: 'STANDINGS' },
        { id: 'stats', label: 'STATS' },
        { id: 'playoffs', label: 'PLAYOFFS' },
        { id: 'trophies', label: 'TROPHIES' },
      ]
        .map(
          (t) =>
            `<button type="button" class="season-hub-tab ${this.hubTab === t.id ? 'active' : ''}" data-hub-tab="${t.id}">${t.label}</button>`
        )
        .join('');

      let bodyHtml = '';
      if (this.hubTab === 'matchup') bodyHtml = this._buildMatchupTab(season, standings);
      else if (this.hubTab === 'schedule') bodyHtml = this._buildScheduleTab(season);
      else if (this.hubTab === 'standings') bodyHtml = this._buildStandingsTab(season, standings);
      else if (this.hubTab === 'stats') bodyHtml = this._buildStatsTab(season);
      else if (this.hubTab === 'playoffs') bodyHtml = this._buildPlayoffsTab(season);
      else if (this.hubTab === 'trophies') bodyHtml = this._buildTrophiesTab();

      this.rootEl.innerHTML = `
        <div class="season-hub-header" style="--team-primary:${userTeam.primary}">
          <div class="season-hub-id">
            ${this.League.getTeamLogoSvg(userTeam.id, 46)}
            <div>
              <div class="season-kicker">${stageBadge} • ${season.quarterLengthMin}M QTR • ${season.difficulty.toUpperCase()}</div>
              <h2 class="season-heading">${escapeHtml(userTeam.fullName)} <span class="season-rec-pill">${myRec}</span></h2>
            </div>
          </div>
          <div class="season-top-actions">
            <button class="hud-btn menu-back-btn" data-action="save-exit">← SAVE &amp; EXIT</button>
          </div>
        </div>

        <div class="season-hub-tabs">${tabsHtml}</div>
        <div class="season-hub-body">${bodyHtml}</div>
      `;

      this.rootEl.querySelector('[data-action="save-exit"]').addEventListener('click', () => {
        this._saveCurrentSlot();
        this.closeToMainMenu();
      });

      this.rootEl.querySelectorAll('[data-hub-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.hubTab = btn.dataset.hubTab;
          this.render();
        });
      });

      this._bindHubBodyEvents(season);
    }

    _buildMatchupTab(season, standings) {
      const game = this._getCurrentUserGame(season);
      if (!game && season.phase === 'playoffs') {
        const r = season.playoffs.round;
        const isBye =
          r === 1 &&
          ['great_lakes', 'heartland'].some((c) =>
            season.playoffs.seeds[c].slice(0, 2).some((s) => s.teamId === season.userTeamId)
          );
        const msg = isBye
          ? 'You earned a First-Round Bye as a Division Champion! Simulate Wild Card Weekend to see who you face in the Divisional Round.'
          : `Your team is out of the ${this._roundName(r)}. Simulate this round to watch the rest of the playoffs unfold!`;
        return `
          <div class="season-bye-card">
            ${this.League.getSuperbOwlSvg(64)}
            <h3>${isBye ? 'FIRST-ROUND BYE!' : this._roundName(r)}</h3>
            <p>${msg}</p>
            <button type="button" class="season-btn primary" data-action="sim-playoff-round">SIM ${this._roundName(r)} →</button>
          </div>`;
      }

      if (!game) return '';

      const homeTeam = this.League.getTeam(game.home);
      const awayTeam = this.League.getTeam(game.away);
      const isUserHome = game.home === season.userTeamId;
      const awayRoster = season.rosters[awayTeam.id];
      const homeRoster = season.rosters[homeTeam.id];
      const leftFillCls = isUserHome ? 'opp' : 'my';
      const rightFillCls = isUserHome ? 'my' : 'opp';

      const siteLabel = game.isSuperbOwl
        ? this.League.SUPERB_OWL_SITE.stadium
        : `${homeTeam.stadium}${homeTeam.dome ? ' (DOME)' : ''}`;
      const typeTag = game.isSuperbOwl
        ? 'SUPERB OWL • SANTA FE'
        : season.phase === 'playoffs'
        ? `${this._roundName(game.round)} • #${game.awaySeed} AT #${game.homeSeed}`
        : game.type === 'division'
        ? 'DIVISION RIVALRY'
        : game.type === 'conference'
        ? 'CONFERENCE GAME'
        : 'INTERCONFERENCE';

      // Head-to-head position comparison bars (aligned with logo sides: Left = Away, Right = Home)
      const compRows = this.Engine.POSITIONS.map((p) => {
        const leftR = awayRoster[p.id];
        const rightR = homeRoster[p.id];
        const leftPct = Math.round(((17 - leftR.rank) / 16) * 100);
        const rightPct = Math.round(((17 - rightR.rank) / 16) * 100);
        return `
          <div class="h2h-bar-row">
            <span class="h2h-val left"><span class="draft-grade-mini ${gradeClass(leftR.grade)}">${leftR.grade}</span> #${leftR.rank}</span>
            <div class="h2h-track left"><div class="h2h-fill ${leftFillCls}" style="width:${leftPct}%"></div></div>
            <span class="h2h-pos">${p.short}</span>
            <div class="h2h-track right"><div class="h2h-fill ${rightFillCls}" style="width:${rightPct}%"></div></div>
            <span class="h2h-val right">#${rightR.rank} <span class="draft-grade-mini ${gradeClass(rightR.grade)}">${rightR.grade}</span></span>
          </div>`;
      }).join('');

      return `
        <div class="h2h-card">
          <div class="h2h-meta-bar">
            <span class="season-pill gold">${typeTag}</span>
            <span class="season-pill">${escapeHtml(siteLabel)}</span>
            <span class="season-pill">${escapeHtml(game.weather.label)}</span>
          </div>

          <div class="h2h-banner">
            <div class="h2h-side ${awayTeam.id === season.userTeamId ? 'is-user' : ''}">
              ${this.League.getTeamLogoSvg(awayTeam.id, 66)}
              <div class="h2h-team-name">${escapeHtml(awayTeam.fullName)}</div>
              <div class="h2h-team-sub">AWAY • ${formatRecord(standings[awayTeam.id])} • OVR ${this.Engine.computeTeamOverall(season.rosters[awayTeam.id])}</div>
            </div>
            <div class="h2h-vs">AT</div>
            <div class="h2h-side ${homeTeam.id === season.userTeamId ? 'is-user' : ''}">
              ${this.League.getTeamLogoSvg(homeTeam.id, 66)}
              <div class="h2h-team-name">${escapeHtml(homeTeam.fullName)}</div>
              <div class="h2h-team-sub">HOME • ${formatRecord(standings[homeTeam.id])} • OVR ${this.Engine.computeTeamOverall(season.rosters[homeTeam.id])}</div>
            </div>
          </div>

          <div class="h2h-actions">
            ${
              season.inProgressGame && season.inProgressGame.gameId === game.id
                ? `<button type="button" class="season-btn primary big" data-action="resume-game">RESUME GAME (${
                    season.inProgressGame.snapshot.quarter <= 4
                      ? `Q${season.inProgressGame.snapshot.quarter}`
                      : 'OT'
                  } • ${season.inProgressGame.snapshot.playerScore}–${season.inProgressGame.snapshot.cpuScore})</button>
                   <button type="button" class="season-btn" data-action="play-game" title="Start this game over from kickoff">RESTART</button>`
                : `<button type="button" class="season-btn primary big" data-action="play-game">PLAY GAME</button>`
            }
            <button type="button" class="season-btn" data-action="sim-user-game" title="Simulate this week's game">SIM GAME</button>
          </div>

          <div class="h2h-comp-section">
            <div class="menu-label">MATCHUP BREAKDOWN (${escapeHtml(awayTeam.abbr)}${!isUserHome ? ' • YOU' : ''} vs ${escapeHtml(homeTeam.abbr)}${isUserHome ? ' • YOU' : ''})</div>
            <div class="h2h-bars">${compRows}</div>
          </div>
        </div>
      `;
    }

    _buildScheduleTab(season) {
      const isTeamView = this.scheduleFilter === 'team';
      let content = '';
      if (isTeamView) {
        const rows = season.schedule
          .map((wk) => {
            const g = wk.games.find(
              (x) => x.home === season.userTeamId || x.away === season.userTeamId
            );
            const isHome = g.home === season.userTeamId;
            const opp = this.League.getTeam(isHome ? g.away : g.home);
            const homeTeam = this.League.getTeam(g.home);
            const isCurr = season.phase === 'regular' && wk.week === season.currentWeek;
            let resHtml = homeTeam.dome
              ? `<span class="sched-weather">DOME</span>`
              : `<span class="sched-weather">—</span>`;
            if (g.played) {
              const myS = isHome ? g.homeScore : g.awayScore;
              const opS = isHome ? g.awayScore : g.homeScore;
              const wl = myS > opS ? 'W' : myS < opS ? 'L' : 'T';
              resHtml = `<span class="sched-res ${wl.toLowerCase()}">${wl} ${myS}–${opS}${g.ot ? ' OT' : ''}</span>`;
            } else if (isCurr) {
              resHtml = `<span class="sched-weather">${escapeHtml(g.weather.label)}</span>`;
            }
            return `
              <tr class="${isCurr ? 'highlight-me' : ''}">
                <td>W${wk.week}</td>
                <td class="team-cell"><span class="sched-ha">${isHome ? 'vs' : '@'}</span> ${this.League.getTeamLogoSvg(opp.id, 20)} ${escapeHtml(opp.fullName)}</td>
                <td>${g.type === 'division' ? '<span class="season-pill gold">DIV</span>' : g.type === 'conference' ? 'CONF' : 'NON'}</td>
                <td>${resHtml}</td>
              </tr>`;
          })
          .join('');
        content = `
          <div class="season-table-wrap">
            <table class="season-table">
              <thead><tr><th>WK</th><th>OPPONENT</th><th>TYPE</th><th>RESULT</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>`;
      } else {
        const wk = season.schedule[Math.max(0, Math.min(15, this.scheduleWeekView - 1))];
        const gamesHtml = wk.games
          .map((g) => {
            const h = this.League.getTeam(g.home);
            const a = this.League.getTeam(g.away);
            const isMe = g.home === season.userTeamId || g.away === season.userTeamId;
            return `
              <div class="league-game-card ${isMe ? 'me' : ''}">
                <div class="lg-team">${this.League.getTeamLogoSvg(a.id, 24)} <span>${a.abbr}</span> <strong>${g.played ? g.awayScore : '-'}</strong></div>
                <span class="lg-at">@</span>
                <div class="lg-team">${this.League.getTeamLogoSvg(h.id, 24)} <span>${h.abbr}</span> <strong>${g.played ? g.homeScore : '-'}</strong></div>
              </div>`;
          })
          .join('');
        const wkBtns = Array.from({ length: 16 }, (_, i) => i + 1)
          .map(
            (n) =>
              `<button type="button" class="wk-pill ${this.scheduleWeekView === n ? 'active' : ''}" data-sched-wk="${n}">${n}</button>`
          )
          .join('');
        content = `
          <div class="wk-picker">${wkBtns}</div>
          <div class="league-games-grid">${gamesHtml}</div>`;
      }

      return `
        <div class="season-subtabs">
          <button type="button" class="season-seg-btn ${isTeamView ? 'active' : ''}" data-sched-filter="team">MY SCHEDULE</button>
          <button type="button" class="season-seg-btn ${!isTeamView ? 'active' : ''}" data-sched-filter="week">LEAGUE BY WEEK</button>
        </div>
        ${content}
      `;
    }

    _buildStandingsTab(season, standings) {
      const showSeeds = season.phase === 'playoffs' || season.currentWeek > 3;
      return this.League.CONFERENCES.map((conf) => {
        const seedMap = {};
        if (showSeeds) {
          const seeds = this.Engine.getConferenceSeeds(season.schedule, conf.id);
          for (const s of seeds) seedMap[s.teamId] = s.seed;
        }

        const divsHtml = conf.divisions
          .map((div) => {
            const rows = this.League.TEAMS.filter((t) => t.division === div.id)
              .map((t) => standings[t.id])
              .sort(this.Engine.compareStandingsRows);

            const trs = rows
              .map((r) => {
                const t = this.League.getTeam(r.teamId);
                const sd = seedMap[t.id];
                const seedBadge = sd
                  ? `<span class="seed-badge ${sd <= 2 ? 'bye' : ''}">#${sd}${sd <= 2 ? ' BYE' : ''}</span>`
                  : '';
                return `
                  <tr class="${t.id === season.userTeamId ? 'highlight-me' : ''}">
                    <td class="team-cell">${this.League.getTeamLogoSvg(t.id, 22)} ${escapeHtml(t.fullName)} ${seedBadge}</td>
                    <td>${r.w}</td>
                    <td>${r.l}</td>
                    <td>${r.t}</td>
                    <td>${r.pf}</td>
                    <td>${r.pa}</td>
                    <td class="${r.diff >= 0 ? 'pos' : 'neg'}">${r.diff > 0 ? '+' : ''}${r.diff}</td>
                  </tr>`;
              })
              .join('');

            return `
              <div class="standings-div">
                <div class="season-div-title">${escapeHtml(div.name)}</div>
                <div class="season-table-wrap">
                  <table class="season-table">
                    <thead><tr><th>TEAM</th><th>W</th><th>L</th><th>T</th><th>PF</th><th>PA</th><th>DIFF</th></tr></thead>
                    <tbody>${trs}</tbody>
                  </table>
                </div>
              </div>`;
          })
          .join('');

        return `
          <div class="standings-conf">
            <div class="season-conf-title" style="color:${conf.color}">${escapeHtml(conf.name)}</div>
            ${divsHtml}
          </div>`;
      }).join('');
    }

    _buildStatsTab(season) {
      const isTeam = this.statsSubTab === 'team';
      let content = '';
      if (isTeam) {
        const s = season.stats[season.userTeamId] || this.Engine.createEmptyTeamStats();
        const cmpPct = s.qbAtt > 0 ? Math.round((s.qbComp / s.qbAtt) * 100) : 0;
        const rbAvg = s.rbAtt > 0 ? (s.rbYards / s.rbAtt).toFixed(1) : '0.0';
        const puntAvg = s.punts > 0 ? (s.puntYards / s.punts).toFixed(1) : '--';
        content = `
          <div class="my-stats-grid">
            <div class="stat-group-card">
              <div class="menu-label">QUARTERBACK</div>
              <div class="stat-kv"><span>Passing</span><strong>${s.qbComp}/${s.qbAtt} (${cmpPct}%) • ${s.qbPassYards} YDS • ${s.qbPassTds} TD</strong></div>
              <div class="stat-kv"><span>QB Rushing</span><strong>${s.qbRushAtt} ATT • ${s.qbRushYards} YDS • ${s.qbRushTds} TD</strong></div>
              <div class="stat-kv"><span>QB Turnovers</span><strong>${s.qbInts} INT • ${s.qbFumbles} FUM</strong></div>
            </div>
            <div class="stat-group-card">
              <div class="menu-label">RUNNING BACK</div>
              <div class="stat-kv"><span>Rushing</span><strong>${s.rbAtt} ATT • ${s.rbYards} YDS (${rbAvg} AVG) • ${s.rbTds} TD</strong></div>
              <div class="stat-kv"><span>RB Turnovers</span><strong>${s.rbFumbles} FUM</strong></div>
            </div>
            <div class="stat-group-card">
              <div class="menu-label">RECEIVING (WR / TE)</div>
              <div class="stat-kv"><span>Catches &amp; Yards</span><strong>${s.recCatches} REC • ${s.recYards} YDS • ${s.recTds} TD</strong></div>
              <div class="stat-kv"><span>YAC &amp; Turnovers</span><strong>${s.recYac} YAC • ${s.recFumbles} FUM</strong></div>
            </div>
            <div class="stat-group-card">
              <div class="menu-label">DEFENSE &amp; KICKING</div>
              <div class="stat-kv"><span>Defense Allowed</span><strong>${s.defPointsAllowed} PTS • ${s.defYardsAllowed} YDS</strong></div>
              <div class="stat-kv"><span>Takeaways &amp; Sacks</span><strong>${s.defTurnovers} TO • ${s.defSacks} SCK</strong></div>
              <div class="stat-kv"><span>Kicking &amp; Punts</span><strong>FG ${s.fgMade}/${s.fgAtt} • PAT ${s.patMade}/${s.patAtt} • PUNT ${puntAvg}</strong></div>
            </div>
          </div>`;
      } else {
        const cats = [
          { id: 'passing', label: 'PASSING' },
          { id: 'rushing', label: 'RUSHING' },
          { id: 'receiving', label: 'RECEIVING' },
          { id: 'defense', label: 'DEFENSE' },
          { id: 'kicking', label: 'KICKING' },
        ];
        const catBtns = cats
          .map(
            (c) =>
              `<button type="button" class="wk-pill ${this.leagueStatCat === c.id ? 'active' : ''}" data-stat-cat="${c.id}">${c.label}</button>`
          )
          .join('');

        const rows = this.League.TEAMS.map((t) => ({
          team: t,
          s: season.stats[t.id] || this.Engine.createEmptyTeamStats(),
        }));

        let headHtml = '';
        let sortFn = null;
        let rowFn = null;
        if (this.leagueStatCat === 'passing') {
          headHtml = '<tr><th>RK</th><th>TEAM</th><th>CMP/ATT</th><th>YDS</th><th>TD</th><th>INT</th><th>QB RUSH</th></tr>';
          sortFn = (a, b) => b.s.qbPassYards - a.s.qbPassYards;
          rowFn = (r) =>
            `<td>${r.s.qbComp}/${r.s.qbAtt}</td><td><strong>${r.s.qbPassYards}</strong></td><td>${r.s.qbPassTds}</td><td>${r.s.qbInts}</td><td>${r.s.qbRushYards}</td>`;
        } else if (this.leagueStatCat === 'rushing') {
          headHtml = '<tr><th>RK</th><th>TEAM</th><th>RB ATT</th><th>RB YDS</th><th>TD</th><th>FUM</th><th>QB RUSH</th></tr>';
          sortFn = (a, b) => b.s.rbYards - a.s.rbYards;
          rowFn = (r) =>
            `<td>${r.s.rbAtt}</td><td><strong>${r.s.rbYards}</strong></td><td>${r.s.rbTds}</td><td>${r.s.rbFumbles}</td><td>${r.s.qbRushYards}</td>`;
        } else if (this.leagueStatCat === 'receiving') {
          headHtml = '<tr><th>RK</th><th>TEAM</th><th>REC</th><th>YDS</th><th>YAC</th><th>TD</th><th>FUM</th></tr>';
          sortFn = (a, b) => b.s.recYards - a.s.recYards;
          rowFn = (r) =>
            `<td>${r.s.recCatches}</td><td><strong>${r.s.recYards}</strong></td><td>${r.s.recYac}</td><td>${r.s.recTds}</td><td>${r.s.recFumbles}</td>`;
        } else if (this.leagueStatCat === 'defense') {
          headHtml = '<tr><th>RK</th><th>TEAM</th><th>PTS ALW</th><th>YDS ALW</th><th>TO</th><th>SACKS</th></tr>';
          sortFn = (a, b) => a.s.defPointsAllowed - b.s.defPointsAllowed || a.s.defYardsAllowed - b.s.defYardsAllowed;
          rowFn = (r) =>
            `<td><strong>${r.s.defPointsAllowed}</strong></td><td>${r.s.defYardsAllowed}</td><td>${r.s.defTurnovers}</td><td>${r.s.defSacks}</td>`;
        } else {
          headHtml = '<tr><th>RK</th><th>TEAM</th><th>FG</th><th>PAT</th><th>PUNTS</th><th>PUNT AVG</th></tr>';
          sortFn = (a, b) => b.s.fgMade - a.s.fgMade;
          rowFn = (r) =>
            `<td><strong>${r.s.fgMade}/${r.s.fgAtt}</strong></td><td>${r.s.patMade}/${r.s.patAtt}</td><td>${r.s.punts}</td><td>${r.s.punts > 0 ? (r.s.puntYards / r.s.punts).toFixed(1) : '--'}</td>`;
        }

        rows.sort(sortFn);
        const bodyRows = rows
          .map(
            (r, idx) => `
            <tr class="${r.team.id === season.userTeamId ? 'highlight-me' : ''}">
              <td>${idx + 1}</td>
              <td class="team-cell">${this.League.getTeamLogoSvg(r.team.id, 20)} ${r.team.abbr}</td>
              ${rowFn(r)}
            </tr>`
          )
          .join('');

        content = `
          <div class="wk-picker">${catBtns}</div>
          <div class="season-table-wrap">
            <table class="season-table">
              <thead>${headHtml}</thead>
              <tbody>${bodyRows}</tbody>
            </table>
          </div>`;
      }

      return `
        <div class="season-subtabs">
          <button type="button" class="season-seg-btn ${isTeam ? 'active' : ''}" data-stats-sub="team">MY TEAM STATS</button>
          <button type="button" class="season-seg-btn ${!isTeam ? 'active' : ''}" data-stats-sub="league">LEAGUE RANKINGS</button>
        </div>
        ${content}
      `;
    }

    _buildPlayoffsTab(season) {
      if (!season.playoffs) {
        return `
          <div class="season-bye-card">
            ${this.League.getSuperbOwlSvg(58)}
            <h3>ROAD TO THE SUPERB OWL — SANTA FE</h3>
            <p>The top 6 teams from each conference qualify after Week 16. Division winners (#1 &amp; #2) earn a First-Round Bye. Check the Standings tab to track the live playoff picture!</p>
          </div>`;
      }

      const po = season.playoffs;
      const renderRound = (rNum, title) => {
        const games = po.rounds[rNum] || [];
        if (games.length === 0) return `<div class="po-round-col"><div class="menu-label">${title}</div><div class="po-tbd">TBD</div></div>`;
        const cards = games
          .map((g) => {
            const h = this.League.getTeam(g.home);
            const a = this.League.getTeam(g.away);
            const isMe = g.home === season.userTeamId || g.away === season.userTeamId;
            return `
              <div class="po-game-card ${isMe ? 'me' : ''} ${g.isSuperbOwl ? 'owl' : ''}">
                <div class="po-team-row ${g.winner === a.id ? 'win' : ''}">
                  <span>#${g.awaySeed}</span>${this.League.getTeamLogoSvg(a.id, 20)}<span>${a.abbr}</span><strong>${g.played ? g.awayScore : '-'}</strong>
                </div>
                <div class="po-team-row ${g.winner === h.id ? 'win' : ''}">
                  <span>#${g.homeSeed}</span>${this.League.getTeamLogoSvg(h.id, 20)}<span>${h.abbr}</span><strong>${g.played ? g.homeScore : '-'}</strong>
                </div>
              </div>`;
          })
          .join('');
        return `<div class="po-round-col"><div class="menu-label">${title}</div>${cards}</div>`;
      };

      return `
        <div class="po-bracket-grid">
          ${renderRound(1, 'WILD CARD')}
          ${renderRound(2, 'DIVISIONAL (RE-SEEDED)')}
          ${renderRound(3, 'CONF CHAMPS')}
          ${renderRound(4, 'SUPERB OWL • SANTA FE')}
        </div>`;
    }

    _buildTrophiesTab() {
      const list = (this.slotData && this.slotData.trophyCase) || [];
      if (list.length === 0) {
        return `
          <div class="season-bye-card">
            ${this.League.getSuperbOwlSvg(58)}
            <h3>TROPHY CASE IS EMPTY</h3>
            <p>Complete a season in this save slot to immortalize your record and Superb Owl championships here.</p>
          </div>`;
      }

      const items = list
        .slice()
        .reverse()
        .map((t) => {
          const champ = this.League.getTeam(t.championTeamId);
          const myTeam = this.League.getTeam(t.userTeamId);
          return `
            <div class="trophy-row ${t.wonSuperbOwl ? 'won' : ''}">
              ${t.wonSuperbOwl ? this.League.getSuperbOwlSvg(42) : this.League.getTeamLogoSvg(myTeam.id, 42)}
              <div class="trophy-info">
                <div class="trophy-title">Season ${t.seasonNumber} — ${escapeHtml(myTeam.fullName)} (${t.record})</div>
                <div class="trophy-sub">
                  ${t.wonSuperbOwl ? '🏆 SUPERB OWL CHAMPION!' : `Finish: ${t.finish} • Champ: ${escapeHtml(champ.fullName)}`}
                  • ${t.quarterLengthMin}m QTR • ${t.difficulty.toUpperCase()}
                </div>
              </div>
            </div>`;
        })
        .join('');
      return `<div class="trophy-list">${items}</div>`;
    }

    _bindHubBodyEvents(season) {
      const resumeBtn = this.rootEl.querySelector('[data-action="resume-game"]');
      if (resumeBtn) {
        resumeBtn.addEventListener('click', () =>
          this._launchUserSeasonGame(season, season.inProgressGame ? season.inProgressGame.snapshot : null)
        );
      }
      const playBtn = this.rootEl.querySelector('[data-action="play-game"]');
      if (playBtn) {
        playBtn.addEventListener('click', () => {
          season.inProgressGame = null;
          this._saveCurrentSlot();
          this._launchUserSeasonGame(season, null);
        });
      }
      const simUserBtn = this.rootEl.querySelector('[data-action="sim-user-game"]');
      if (simUserBtn) {
        simUserBtn.addEventListener('click', () => this._simUserGame(season));
      }
      const simPoBtn = this.rootEl.querySelector('[data-action="sim-playoff-round"]');
      if (simPoBtn) {
        simPoBtn.addEventListener('click', () => this._simPlayoffRoundWithoutUser(season));
      }

      this.rootEl.querySelectorAll('[data-sched-filter]').forEach((b) =>
        b.addEventListener('click', () => {
          this.scheduleFilter = b.dataset.schedFilter;
          this.render();
        })
      );
      this.rootEl.querySelectorAll('[data-sched-wk]').forEach((b) =>
        b.addEventListener('click', () => {
          this.scheduleWeekView = Number(b.dataset.schedWk);
          this.render();
        })
      );
      this.rootEl.querySelectorAll('[data-stats-sub]').forEach((b) =>
        b.addEventListener('click', () => {
          this.statsSubTab = b.dataset.statsSub;
          this.render();
        })
      );
      this.rootEl.querySelectorAll('[data-stat-cat]').forEach((b) =>
        b.addEventListener('click', () => {
          this.leagueStatCat = b.dataset.statCat;
          this.render();
        })
      );
    }

    // =========================================================================
    // 5. LAUNCHING & COMPLETING USER GAME + WEEKLY CPU SIMULATION WRAP-UP
    // =========================================================================
    _launchUserSeasonGame(season, resumeSnapshot = null) {
      const game = this._getCurrentUserGame(season);
      if (!game || !global.qbGame) return;

      const isUserHome = game.home === season.userTeamId;
      const oppId = isUserHome ? game.away : game.home;
      const homeTeam = this.League.getTeam(game.home);

      const userOffMod = this.Engine.computeMatchupModifiers(
        season.rosters[season.userTeamId],
        season.rosters[oppId]
      );
      const cpuOffMod = this.Engine.computeMatchupModifiers(
        season.rosters[oppId],
        season.rosters[season.userTeamId]
      );

      const theme = game.isSuperbOwl
        ? {
            primary: this.League.SUPERB_OWL_SITE.primary,
            secondary: this.League.SUPERB_OWL_SITE.secondary,
            accent: this.League.SUPERB_OWL_SITE.accent,
            endZoneLabel: 'SUPERB OWL • SANTA FE',
            midfieldAbbr: 'OWL',
          }
        : {
            primary: homeTeam.primary,
            secondary: homeTeam.secondary,
            accent: homeTeam.accent,
            endZoneLabel: homeTeam.name.toUpperCase(),
            midfieldAbbr: homeTeam.abbr,
          };

      this.overlayEl.classList.add('hidden');

      const ctx = {
        quarterDuration: season.quarterLengthMin * 60,
        isPlayoff: season.phase === 'playoffs',
        isSuperbOwl: Boolean(game.isSuperbOwl),
        isUserHome,
        isNeutralSite: Boolean(game.isSuperbOwl),
        difficulty: season.difficulty,
        weather: game.weather,
        userOffMod,
        cpuOffMod,
        theme,
        onSaveProgress: (snap) => {
          season.inProgressGame = {
            gameId: game.id,
            savedAt: Date.now(),
            snapshot: snap,
          };
          this._saveCurrentSlot();
        },
        onAbort: () => {
          this.overlayEl.classList.remove('hidden');
          const menuEl = document.getElementById('menu-overlay');
          if (menuEl) menuEl.classList.add('hidden');
          this.view = 'hub';
          this.render();
        },
        onComplete: (res) => {
          this._finishUserGameAndSimRest(season, game, res);
        },
      };

      if (resumeSnapshot && typeof global.qbGame.resumeSeasonGame === 'function') {
        global.qbGame.resumeSeasonGame(ctx, resumeSnapshot);
      } else {
        global.qbGame.startSeasonGame(ctx);
      }
    }

    _simUserGame(season) {
      const game = this._getCurrentUserGame(season);
      if (!game) return;
      const isUserHome = game.home === season.userTeamId;
      const sim = this.Engine.simulateCpuGame(game.home, game.away, season.rosters, {
        quarterLengthMin: season.quarterLengthMin,
        weather: game.weather,
        isPlayoff: season.phase === 'playoffs',
      });
      this._finishUserGameAndSimRest(season, game, {
        userScore: isUserHome ? sim.homeScore : sim.awayScore,
        oppScore: isUserHome ? sim.awayScore : sim.homeScore,
        ot: sim.ot,
        userBox: isUserHome ? sim.homeBox : sim.awayBox,
        oppBox: isUserHome ? sim.awayBox : sim.homeBox,
      });
    }

    _finishUserGameAndSimRest(season, game, res) {
      const isUserHome = game.home === season.userTeamId;
      const oppId = isUserHome ? game.away : game.home;
      game.played = true;
      game.homeScore = isUserHome ? res.userScore : res.oppScore;
      game.awayScore = isUserHome ? res.oppScore : res.userScore;
      game.ot = Boolean(res.ot);

      if (season.phase === 'regular') {
        this.Engine.mergeBoxScoreIntoSeasonStats(season.stats, season.userTeamId, res.userBox);
        this.Engine.mergeBoxScoreIntoSeasonStats(season.stats, oppId, res.oppBox);
      } else {
        const homeWon = game.homeScore > game.awayScore;
        game.winner = homeWon ? game.home : game.away;
        game.winnerSeed = homeWon ? game.homeSeed : game.awaySeed;
      }

      // Simulate all other games in this week/round
      const cpuResults = [];
      if (season.phase === 'regular') {
        const wk = season.schedule[season.currentWeek - 1];
        for (const g of wk.games) {
          if (g.played) continue;
          const sim = this.Engine.simulateCpuGame(g.home, g.away, season.rosters, {
            quarterLengthMin: season.quarterLengthMin,
            weather: g.weather,
            isPlayoff: false,
          });
          g.played = true;
          g.homeScore = sim.homeScore;
          g.awayScore = sim.awayScore;
          g.ot = sim.ot;
          this.Engine.mergeBoxScoreIntoSeasonStats(season.stats, g.home, sim.homeBox);
          this.Engine.mergeBoxScoreIntoSeasonStats(season.stats, g.away, sim.awayBox);
          cpuResults.push({ game: g, homeBox: sim.homeBox, awayBox: sim.awayBox });
        }

        // Advance week or enter playoffs
        if (season.currentWeek < 16) {
          season.currentWeek += 1;
        } else {
          season.phase = 'playoffs';
          season.playoffs = this.Engine.createPlayoffs(season.schedule);
        }
      } else {
        const roundGames = season.playoffs.rounds[season.playoffs.round] || [];
        for (const g of roundGames) {
          if (g.played) continue;
          const sim = this.Engine.simulateCpuGame(g.home, g.away, season.rosters, {
            quarterLengthMin: season.quarterLengthMin,
            weather: g.weather,
            isPlayoff: true,
          });
          g.played = true;
          g.homeScore = sim.homeScore;
          g.awayScore = sim.awayScore;
          g.ot = sim.ot;
          const homeWon = sim.homeScore > sim.awayScore;
          g.winner = homeWon ? g.home : g.away;
          g.winnerSeed = homeWon ? g.homeSeed : g.awaySeed;
          cpuResults.push({ game: g, homeBox: sim.homeBox, awayBox: sim.awayBox });
        }
        this.Engine.advancePlayoffsIfRoundComplete(season.playoffs);
        if (season.playoffs.champion) {
          this._completeSeason(season);
        }
      }

      season.inProgressGame = null;
      this._saveCurrentSlot();
      const homeBox = isUserHome ? res.userBox : res.oppBox;
      const awayBox = isUserHome ? res.oppBox : res.userBox;
      this.lastWrapup = {
        userGame: game,
        userTeamId: season.userTeamId,
        userHomeBox: homeBox,
        userAwayBox: awayBox,
        cpuResults,
        seasonFinished: season.phase === 'complete',
      };

      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');
      this.overlayEl.classList.remove('hidden');
      this.view = 'game_summary';
      this.render();
    }

    _simPlayoffRoundWithoutUser(season) {
      const roundGames = season.playoffs.rounds[season.playoffs.round] || [];
      const cpuResults = [];
      for (const g of roundGames) {
        if (g.played) continue;
        const sim = this.Engine.simulateCpuGame(g.home, g.away, season.rosters, {
          quarterLengthMin: season.quarterLengthMin,
          weather: g.weather,
          isPlayoff: true,
        });
        g.played = true;
        g.homeScore = sim.homeScore;
        g.awayScore = sim.awayScore;
        g.ot = sim.ot;
        const homeWon = sim.homeScore > sim.awayScore;
        g.winner = homeWon ? g.home : g.away;
        g.winnerSeed = homeWon ? g.homeSeed : g.awaySeed;
        cpuResults.push({ game: g, homeBox: sim.homeBox, awayBox: sim.awayBox });
      }
      this.Engine.advancePlayoffsIfRoundComplete(season.playoffs);
      if (season.playoffs.champion) {
        this._completeSeason(season);
      }
      this._saveCurrentSlot();
      this.lastWrapup = {
        userGame: null,
        userTeamId: season.userTeamId,
        cpuResults,
        seasonFinished: season.phase === 'complete',
      };
      this.view = season.phase === 'complete' ? 'season_end' : 'wrapup';
      this.render();
    }

    _completeSeason(season) {
      season.phase = 'complete';
      const standings = this.Engine.computeStandings(season.schedule);
      const rec = formatRecord(standings[season.userTeamId]);
      const champId = season.playoffs.champion;
      const wonSuperbOwl = champId === season.userTeamId;

      let finish = 'Missed Playoffs';
      if (wonSuperbOwl) finish = 'Superb Owl Champion';
      else if (season.playoffs.rounds[4].some((g) => g.home === season.userTeamId || g.away === season.userTeamId))
        finish = 'Superb Owl Runner-Up';
      else if (season.playoffs.rounds[3].some((g) => g.home === season.userTeamId || g.away === season.userTeamId))
        finish = 'Conf Championship';
      else if (season.playoffs.rounds[2].some((g) => g.home === season.userTeamId || g.away === season.userTeamId))
        finish = 'Divisional Round';
      else if (season.playoffs.rounds[1].some((g) => g.home === season.userTeamId || g.away === season.userTeamId))
        finish = 'Wild Card Round';

      this.slotData.trophyCase = this.slotData.trophyCase || [];
      this.slotData.trophyCase.push({
        seasonNumber: season.seasonNumber,
        userTeamId: season.userTeamId,
        championTeamId: champId,
        wonSuperbOwl,
        record: rec,
        finish,
        difficulty: season.difficulty,
        quarterLengthMin: season.quarterLengthMin,
        completedAt: Date.now(),
      });
      this.lastFinishedSeason = season;
      this.slotData.offseason = {
        nextSeasonNumber: season.seasonNumber + 1,
        userTeamId: season.userTeamId,
        difficulty: season.difficulty,
        quarterLengthMin: season.quarterLengthMin,
        retirements: this.Engine.rollOffseasonRetirements(season.rosters),
        draftOrder: this.Engine.computeOffseasonDraftOrder(season.schedule, season.playoffs),
      };
      this.slotData.activeSeason = null;
      this._saveCurrentSlot();
    }

    // =========================================================================
    // 5b. POST-GAME TEAM-VS-TEAM STATS COMPARISON (BEFORE WEEKLY WRAP-UP)
    // =========================================================================
    _renderGameSummary() {
      const w = this.lastWrapup;
      if (!w || !w.userGame) {
        this.view = w && w.seasonFinished ? 'season_end' : 'wrapup';
        this.render();
        return;
      }

      const g = w.userGame;
      const awayTeam = this.League.getTeam(g.away);
      const homeTeam = this.League.getTeam(g.home);
      const aBox = w.userAwayBox || this.Engine.createEmptyTeamStats();
      const hBox = w.userHomeBox || this.Engine.createEmptyTeamStats();
      const isUserHome = g.home === w.userTeamId;
      const myS = isUserHome ? g.homeScore : g.awayScore;
      const opS = isUserHome ? g.awayScore : g.homeScore;
      const outcome = myS > opS ? 'VICTORY!' : myS < opS ? 'DEFEAT' : 'TIE GAME';

      const aTotalYds = (aBox.qbPassYards || 0) + (aBox.qbRushYards || 0) + (aBox.rbYards || 0);
      const hTotalYds = (hBox.qbPassYards || 0) + (hBox.qbRushYards || 0) + (hBox.rbYards || 0);
      const aRushYds = (aBox.rbYards || 0) + (aBox.qbRushYards || 0);
      const hRushYds = (hBox.rbYards || 0) + (hBox.qbRushYards || 0);
      const aRushAtt = (aBox.rbAtt || 0) + (aBox.qbRushAtt || 0);
      const hRushAtt = (hBox.rbAtt || 0) + (hBox.qbRushAtt || 0);
      const aTO = (aBox.qbInts || 0) + (aBox.qbFumbles || 0) + (aBox.rbFumbles || 0) + (aBox.recFumbles || 0);
      const hTO = (hBox.qbInts || 0) + (hBox.qbFumbles || 0) + (hBox.rbFumbles || 0) + (hBox.recFumbles || 0);

      const statRows = [
        { label: 'TOTAL YARDS', a: `${aTotalYds}`, h: `${hTotalYds}` },
        { label: 'PASSING (CMP/ATT)', a: `${aBox.qbComp}/${aBox.qbAtt}`, h: `${hBox.qbComp}/${hBox.qbAtt}` },
        { label: 'PASSING YARDS', a: `${aBox.qbPassYards}`, h: `${hBox.qbPassYards}` },
        { label: 'PASSING TDS', a: `${aBox.qbPassTds}`, h: `${hBox.qbPassTds}` },
        { label: 'RECEIVING YAC', a: `${aBox.recYac}`, h: `${hBox.recYac}` },
        { label: 'RUSHING (ATT • YDS)', a: `${aRushAtt} • ${aRushYds}`, h: `${hRushAtt} • ${hRushYds}` },
        { label: 'RUSHING TDS', a: `${(aBox.rbTds || 0) + (aBox.qbRushTds || 0)}`, h: `${(hBox.rbTds || 0) + (hBox.qbRushTds || 0)}` },
        { label: 'DEF TAKEAWAYS', a: `${aBox.defTurnovers}`, h: `${hBox.defTurnovers}` },
        { label: 'TURNOVERS LOST', a: `${aTO}`, h: `${hTO}` },
        { label: 'FIELD GOALS', a: `${aBox.fgMade}/${aBox.fgAtt}`, h: `${hBox.fgMade}/${hBox.fgAtt}` },
        { label: 'EXTRA POINTS', a: `${aBox.patMade}/${aBox.patAtt}`, h: `${hBox.patMade}/${hBox.patAtt}` },
      ];

      const rowsHtml = statRows
        .map(
          (r) => `
          <div class="box-comp-row">
            <span class="box-comp-val left">${r.a}</span>
            <span class="box-comp-lbl">${r.label}</span>
            <span class="box-comp-val right">${r.h}</span>
          </div>`
        )
        .join('');

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">FINAL BOX SCORE${g.ot ? ' • OVERTIME' : ''}</div>
            <h2 class="season-heading">${outcome}</h2>
          </div>
          <button class="season-btn primary" data-action="next-wrapup">
            ${w.seasonFinished ? 'SUPERB OWL CEREMONY →' : 'WEEKLY WRAP-UP →'}
          </button>
        </div>

        <div class="h2h-banner compact">
          <div class="h2h-side">
            ${this.League.getTeamLogoSvg(awayTeam.id, 52)}
            <div class="h2h-team-name">${escapeHtml(awayTeam.fullName)}</div>
            <div class="box-big-score">${g.awayScore}</div>
          </div>
          <div class="h2h-vs">FINAL</div>
          <div class="h2h-side">
            ${this.League.getTeamLogoSvg(homeTeam.id, 52)}
            <div class="h2h-team-name">${escapeHtml(homeTeam.fullName)}</div>
            <div class="box-big-score">${g.homeScore}</div>
          </div>
        </div>

        <div class="season-hub-body">
          <div class="box-comp-list">${rowsHtml}</div>
        </div>
      `;

      this.rootEl.querySelector('[data-action="next-wrapup"]').addEventListener('click', () => {
        this.view = w.seasonFinished ? 'season_end' : 'wrapup';
        this.render();
      });
    }

    // =========================================================================
    // 6. QUICK SKIPPABLE WEEKLY CPU WRAP-UP
    // =========================================================================
    _renderWrapup() {
      const w = this.lastWrapup;
      if (!w) {
        this.view = 'hub';
        this.render();
        return;
      }

      let userBanner = '';
      if (w.userGame) {
        const g = w.userGame;
        const h = this.League.getTeam(g.home);
        const a = this.League.getTeam(g.away);
        const isHome = g.home === w.userTeamId;
        const myS = isHome ? g.homeScore : g.awayScore;
        const opS = isHome ? g.awayScore : g.homeScore;
        const outcome = myS > opS ? 'VICTORY!' : myS < opS ? 'DEFEAT' : 'TIE GAME';
        userBanner = `
          <div class="wrapup-user-banner">
            <div class="wrapup-outcome">${outcome}${g.ot ? ' (OT)' : ''}</div>
            <div class="wrapup-scoreline">
              ${this.League.getTeamLogoSvg(a.id, 34)} <span>${a.abbr} <strong>${g.awayScore}</strong></span>
              <span class="wrapup-sep">–</span>
              <span><strong>${g.homeScore}</strong> ${h.abbr}</span> ${this.League.getTeamLogoSvg(h.id, 34)}
            </div>
          </div>`;
      }

      // Compute top weekly stat highlights across ALL games (including the user's game!)
      let bestPass = null;
      let bestRush = null;
      let biggestMargin = null;
      const allWeekGames = w.cpuResults.slice();
      if (w.userGame && w.userHomeBox && w.userAwayBox) {
        allWeekGames.push({
          game: w.userGame,
          homeBox: w.userHomeBox,
          awayBox: w.userAwayBox,
        });
      }
      for (const c of allWeekGames) {
        const pairs = [
          { id: c.game.home, box: c.homeBox },
          { id: c.game.away, box: c.awayBox },
        ];
        for (const p of pairs) {
          if (!bestPass || (p.box.qbPassYards || 0) > bestPass.yds) {
            bestPass = { id: p.id, yds: p.box.qbPassYards || 0, tds: p.box.qbPassTds || 0 };
          }
          const rushYds = (p.box.rbYards || 0) + (p.box.qbRushYards || 0);
          const rushTds = (p.box.rbTds || 0) + (p.box.qbRushTds || 0);
          if (!bestRush || rushYds > bestRush.yds) {
            bestRush = { id: p.id, yds: rushYds, tds: rushTds };
          }
        }
        const margin = Math.abs(c.game.homeScore - c.game.awayScore);
        if (!biggestMargin || margin > biggestMargin.margin) {
          biggestMargin = { game: c.game, margin };
        }
      }

      const highlights = [];
      if (bestPass) {
        const t = this.League.getTeam(bestPass.id);
        highlights.push(`<strong>TOP PASSER:</strong> ${escapeHtml(t.fullName)} QB — ${bestPass.yds} yds, ${bestPass.tds} TD`);
      }
      if (bestRush) {
        const t = this.League.getTeam(bestRush.id);
        highlights.push(`<strong>TOP RUSHER:</strong> ${escapeHtml(t.fullName)} RB — ${bestRush.yds} yds, ${bestRush.tds} TD`);
      }
      if (biggestMargin) {
        const g = biggestMargin.game;
        const winId = g.homeScore >= g.awayScore ? g.home : g.away;
        const loseId = g.homeScore >= g.awayScore ? g.away : g.home;
        highlights.push(
          `<strong>STATEMENT WIN:</strong> ${this.League.getTeam(winId).abbr} ${Math.max(g.homeScore, g.awayScore)}–${Math.min(g.homeScore, g.awayScore)} over ${this.League.getTeam(loseId).abbr}`
        );
      }

      const cpuCards = w.cpuResults
        .map(({ game: g }) => {
          const h = this.League.getTeam(g.home);
          const a = this.League.getTeam(g.away);
          return `
            <div class="league-game-card">
              <div class="lg-team">${this.League.getTeamLogoSvg(a.id, 22)} <span>${a.abbr}</span> <strong>${g.awayScore}</strong></div>
              <span class="lg-at">${g.ot ? 'OT' : '@'}</span>
              <div class="lg-team">${this.League.getTeamLogoSvg(h.id, 22)} <span>${h.abbr}</span> <strong>${g.homeScore}</strong></div>
            </div>`;
        })
        .join('');

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">AROUND THE LEAGUE</div>
            <h2 class="season-heading">WEEKLY WRAP-UP</h2>
          </div>
          <button class="season-btn primary" data-action="continue-hub">CONTINUE →</button>
        </div>

        ${userBanner}

        <div class="wrapup-highlights">
          ${highlights.map((h) => `<div class="wrapup-hl-pill">${h}</div>`).join('')}
        </div>

        <div class="menu-label">SIMULATED LEAGUE SCORES</div>
        <div class="league-games-grid">${cpuCards}</div>
      `;

      this.rootEl.querySelector('[data-action="continue-hub"]').addEventListener('click', () => {
        this.hubTab = 'matchup';
        this.view = 'hub';
        this.render();
      });
    }

    // =========================================================================
    // 7. SUPERB OWL CHAMPIONSHIP / SEASON COMPLETE SCREEN
    // =========================================================================
    _renderSeasonEnd() {
      const season = this.lastFinishedSeason;
      const champId = season ? season.playoffs.champion : null;
      const champ = champId ? this.League.getTeam(champId) : this.League.TEAMS[0];
      const won = season && champId === season.userTeamId;
      const owlGame = season ? season.playoffs.rounds[4][0] : null;
      const scoreLine = owlGame
        ? `${this.League.getTeam(owlGame.away).abbr} ${owlGame.awayScore} – ${owlGame.homeScore} ${this.League.getTeam(owlGame.home).abbr}`
        : '';

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">SUPERB OWL • SANTA FE, NM</div>
            <h2 class="season-heading">SEASON COMPLETE</h2>
          </div>
          <button type="button" class="hud-btn menu-back-btn" data-action="back-main">← HOME</button>
        </div>
        <div class="season-end-hero">
          ${this.League.getSuperbOwlSvg(88)}
          <div class="season-kicker">SUPERB OWL • SANTA FE, NM</div>
          <h2 class="season-heading">${won ? '🏆 YOU WON THE SUPERB OWL!' : `${escapeHtml(champ.fullName)} WIN THE SUPERB OWL!`}</h2>
          <div class="season-end-champ">
            ${this.League.getTeamLogoSvg(champ.id, 52)}
            <span>${escapeHtml(scoreLine)}</span>
          </div>
          <p class="season-intro">Season ${season ? season.seasonNumber : ''} has been saved to this slot's Trophy Case.</p>
          <div class="season-slot-actions center">
            <button type="button" class="season-btn primary" data-action="enter-offseason">ENTER OFFSEASON (RETIREMENTS &amp; DRAFT) →</button>
            <button type="button" class="season-btn" data-action="back-slots">SAVE SLOTS</button>
          </div>
        </div>
      `;

      this.rootEl.querySelector('[data-action="enter-offseason"]').addEventListener('click', () => {
        this.view = 'offseason_retirements';
        this.render();
      });
      this.rootEl.querySelector('[data-action="back-slots"]').addEventListener('click', () => {
        this.view = 'slots';
        this.render();
      });
      this.rootEl.querySelector('[data-action="back-main"]').addEventListener('click', () => {
        this.closeToMainMenu();
      });
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const ui = new SeasonUIController();
    global.QBSeasonUI = ui;
    const openBtn = document.getElementById('open-season-btn');
    if (openBtn) {
      openBtn.addEventListener('click', () => ui.open());
    }
  });
})(window);
