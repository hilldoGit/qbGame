(function (global) {
  'use strict';

  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function generateLeagueCode(len = 6) {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return out;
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

  function buildScheduleFromGames(games) {
    const byWeek = {};
    for (const g of games || []) {
      if (!byWeek[g.week]) byWeek[g.week] = [];
      byWeek[g.week].push({
        id: g.id,
        week: g.week,
        home: g.home_team_id,
        away: g.away_team_id,
        played: g.status === 'final',
        homeScore: g.home_score,
        awayScore: g.away_score,
        weather: g.weather || { mode: 'off', mph: 0 },
        isH2H: Boolean(g.is_h2h),
        status: g.status,
        homeSubmittedBy: g.home_submitted_by,
        awaySubmittedBy: g.away_submitted_by,
      });
    }
    const weeks = [];
    for (let w = 1; w <= 16; w++) {
      weeks.push({ week: w, games: byWeek[w] || [] });
    }
    return weeks;
  }

  class OnlineLeagueController {
    constructor({ rootEl, overlayEl, onBackToSolo }) {
      this.rootEl = rootEl;
      this.overlayEl = overlayEl;
      this.onBackToSolo = onBackToSolo;

      this.userId = null;
      this.view = 'home'; // home | create | join | lobby | hub
      this.hubTab = 'matchup'; // matchup | schedule | standings | stats
      this.statsSubTab = 'team'; // team | league
      this.leagueStatCat = 'passing'; // passing | rushing | receiving | defense | kicking
      this.scheduleWeek = 1;

      this.loading = false;
      this.errorMsg = null;
      this.statusMsg = null;

      this.myLeagues = [];
      this.activeLeague = null;
      this.members = [];
      this.games = [];
      this.lastDraftReveal = null;
      this.draftPollTimer = null;
      this.lookInGameId = null;
      this.lookInPollTimer = null;
      this.statusTimer = null;
      this.editingProfile = false;

      // Create / Join form state
      this.createForm = {
        leagueName: 'Midwest League',
        displayName: this._loadDisplayName(),
        teamId: 'chi',
        difficulty: 'easy',
        quarterLengthMin: 10,
      };
      this.joinCode = '';
      this.joinPreview = null; // { league, members }
      this.joinForm = {
        displayName: this._loadDisplayName(),
        teamId: '',
      };
    }

    get League() {
      return global.QBSeasonLeague;
    }

    get Engine() {
      return global.QBSeasonEngine;
    }

    get Supa() {
      return global.QBSupabase;
    }

    _loadDisplayName() {
      try {
        return global.localStorage.getItem('qbGame.onlineDisplayName') || '';
      } catch (_e) {
        return '';
      }
    }

    _saveDisplayName(name) {
      try {
        if (name) global.localStorage.setItem('qbGame.onlineDisplayName', name);
      } catch (_e) {
        // Ignore storage errors
      }
    }

    async open() {
      this._stopDraftPoll();
      this.view = 'home';
      this.lastDraftReveal = null;
      this.errorMsg = null;
      this.statusMsg = null;
      this.loading = true;
      this.render();

      try {
        if (!this.Supa) {
          throw new Error('Supabase client script is not loaded.');
        }
        const session = await this.Supa.ensureSession();
        this.userId = session && session.user ? session.user.id : null;
        if (!this.userId) {
          throw new Error('Could not establish an anonymous session.');
        }
        await this._loadMyLeagues();
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
      } finally {
        this.loading = false;
        this.render();
      }
    }

    _friendlyError(err) {
      const msg = (err && (err.message || err.error_description)) || String(err || 'Unknown error');
      if (/anonymous/i.test(msg) && /disabled/i.test(msg)) {
        return 'Anonymous sign-ins are disabled in Supabase. Enable "Allow anonymous sign-ins" in Supabase Dashboard → Authentication → Providers.';
      }
      return msg;
    }

    async _loadMyLeagues() {
      const client = this.Supa.getClient();
      const { data: mems, error: memErr } = await client
        .from('league_members')
        .select('league_id, team_id, display_name, is_commissioner')
        .eq('user_id', this.userId);
      if (memErr) throw memErr;

      if (!mems || mems.length === 0) {
        this.myLeagues = [];
        return;
      }

      const ids = mems.map((m) => m.league_id);
      const { data: leagues, error: lgErr } = await client
        .from('leagues')
        .select('*')
        .in('id', ids)
        .order('updated_at', { ascending: false });
      if (lgErr) throw lgErr;

      const memByLeague = {};
      for (const m of mems) memByLeague[m.league_id] = m;

      this.myLeagues = (leagues || []).map((lg) => ({
        league: lg,
        member: memByLeague[lg.id],
      }));
    }

    async openWithCode(code) {
      await this.open();
      if (!this.userId) return;
      this.joinCode = String(code || '').trim().toUpperCase();
      this.view = 'join';
      await this._handleLookupJoinCode();
    }

    async openLeagueDirect(leagueId) {
      this._stopDraftPoll();
      this.errorMsg = null;
      this.statusMsg = null;
      this.loading = true;
      this.view = 'hub';
      this.render();
      try {
        if (!this.Supa) throw new Error('Supabase client script is not loaded.');
        const session = await this.Supa.ensureSession();
        this.userId = session && session.user ? session.user.id : null;
        if (!this.userId) throw new Error('Could not establish an anonymous session.');
        await this._openLeague(leagueId);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.loading = false;
        this.view = 'home';
        this.render();
      }
    }

    _setStatus(msg, autoClearMs = 3200) {
      if (this.statusTimer) {
        clearTimeout(this.statusTimer);
        this.statusTimer = null;
      }
      this.statusMsg = msg || null;
      if (msg && autoClearMs > 0) {
        this.statusTimer = setTimeout(() => {
          this.statusTimer = null;
          if (this.statusMsg === msg) {
            this.statusMsg = null;
            this.render();
          }
        }, autoClearMs);
      }
    }

    async _shareLeagueLink(code, name) {
      const url = `${global.location.origin}${global.location.pathname}?league=${encodeURIComponent(code)}`;
      if (navigator.share) {
        try {
          await navigator.share({
            title: `${name || 'QB Passing Game'} — Online League`,
            text: `Join my QB Passing Game Online League (Code: ${code})`,
            url,
          });
          this._setStatus(`Shared invite link for ${code}!`);
          this.render();
          return;
        } catch (_e) {
          // Fall back to clipboard copy
        }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(url);
          this._setStatus(`Copied league invite link (${code})!`);
          this.render();
          return;
        } catch (_e) {
          // Ignore
        }
      }
      this._setStatus(`Share link: ${url}`, 6000);
      this.render();
    }

    _stopDraftPoll() {
      if (this.draftPollTimer) {
        clearInterval(this.draftPollTimer);
        this.draftPollTimer = null;
      }
      if (this.lookInPollTimer) {
        clearInterval(this.lookInPollTimer);
        this.lookInPollTimer = null;
      }
    }

    _syncDraftPoll() {
      this._stopDraftPoll();
      if (this.view !== 'draft' || !this.activeLeague) return;
      const draft = this.activeLeague.league_state && this.activeLeague.league_state.draft;
      if (!draft || draft.completed) return;
      const slot = draft.pickOrder && draft.pickOrder[draft.currentPickIdx];
      const myMem = this._getMyMember();
      // Auto-poll every 6s only while tab is visible and waiting on a friend to pick
      if (slot && myMem && slot.teamId !== myMem.team_id) {
        this.draftPollTimer = setInterval(() => {
          if (document.hidden || this.view !== 'draft' || this.loading || !this.activeLeague) return;
          this._silentRefreshLeague(this.activeLeague.id);
        }, 6000);
      }
    }

    async _silentRefreshLeague(leagueId) {
      try {
        const client = this.Supa.getClient();
        const { data: lg, error } = await client
          .from('leagues')
          .select('*')
          .eq('id', leagueId)
          .single();
        if (error || !lg) return;
        const prevIdx =
          this.activeLeague &&
          this.activeLeague.league_state &&
          this.activeLeague.league_state.draft
            ? this.activeLeague.league_state.draft.currentPickIdx
            : -1;
        const nextIdx =
          lg.league_state && lg.league_state.draft
            ? lg.league_state.draft.currentPickIdx
            : -1;
        if (lg.status !== this.activeLeague.status || nextIdx !== prevIdx) {
          this.activeLeague = lg;
          if (lg.status !== 'draft') {
            this._stopDraftPoll();
            await this._openLeague(leagueId);
          } else {
            this.render();
            this._syncDraftPoll();
          }
        }
      } catch (_e) {
        // Ignore transient poll errors
      }
    }

    async _openLeague(leagueId) {
      this._stopDraftPoll();
      this.loading = true;
      this.errorMsg = null;
      this.statusMsg = null;
      this.render();

      try {
        const client = this.Supa.getClient();
        const [{ data: lg, error: lgErr }, { data: mems, error: memErr }, { data: gms, error: gmErr }] =
          await Promise.all([
            client.from('leagues').select('*').eq('id', leagueId).single(),
            client.from('league_members').select('*').eq('league_id', leagueId).order('joined_at', { ascending: true }),
            client
              .from('league_games')
              .select('*')
              .eq('league_id', leagueId)
              .order('week', { ascending: true }),
          ]);
        if (lgErr) throw lgErr;
        if (memErr) throw memErr;
        if (gmErr) throw gmErr;

        this.activeLeague = lg;
        this.members = mems || [];
        const activeSeasonNum = lg.season_number || 1;
        this.games = (gms || []).filter((g) => (g.season_number || 1) === activeSeasonNum);

        // Hydrate live H2H status & scores from online_matches so League Progress always reflects active matches
        const activeH2hIds = this.games
          .filter((g) => g.is_h2h && g.status !== 'final')
          .map((g) => g.id);
        if (activeH2hIds.length > 0) {
          try {
            const { data: liveMatches } = await client
              .from('online_matches')
              .select('league_game_id, status, game_state')
              .in('league_game_id', activeH2hIds);
            if (Array.isArray(liveMatches) && liveMatches.length > 0) {
              const byGameId = new Map(liveMatches.map((m) => [m.league_game_id, m]));
              for (const g of this.games) {
                const m = byGameId.get(g.id);
                if (!m || !m.game_state) continue;
                const gs = m.game_state;
                if (m.status === 'active') {
                  g.status = 'in_progress';
                  g.home_score = gs.homeScore ?? 0;
                  g.away_score = gs.awayScore ?? 0;
                  g.box_score = {
                    ...(g.box_score || {}),
                    live: {
                      ...((g.box_score && g.box_score.live) || {}),
                      quarter: gs.quarter || 1,
                      clockSec: gs.clockSec ?? 0,
                      down: gs.down || 1,
                      yardsToGo: gs.yardsToGo || 10,
                      yardLine: gs.yardLine || 25,
                      homeScore: gs.homeScore ?? 0,
                      awayScore: gs.awayScore ?? 0,
                    },
                  };
                }
              }
            }
          } catch (_e) {
            // Non-fatal: fall back to league_games row
          }
        }

        this.scheduleWeek = lg.current_week || 1;
        this.view =
          lg.status === 'lobby'
            ? 'lobby'
            : lg.status === 'draft'
            ? 'draft'
            : 'hub';
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
      } finally {
        this.loading = false;
        this.render();
        this._syncDraftPoll();
      }
    }

    _getMyMember() {
      return this.members.find((m) => m.user_id === this.userId) || null;
    }

    _memberByTeam(teamId) {
      return this.members.find((m) => m.team_id === teamId) || null;
    }

    async _handleCreateLeague() {
      const leagueName = (this.createForm.leagueName || '').trim();
      const displayName = (this.createForm.displayName || '').trim();
      const teamId = this.createForm.teamId;
      if (!leagueName) {
        this.errorMsg = 'Please enter a league name.';
        this.render();
        return;
      }
      if (!displayName) {
        this.errorMsg = 'Please enter your display name.';
        this.render();
        if (this.rootEl) this.rootEl.scrollTop = 0;
        return;
      }
      this._saveDisplayName(displayName);
      this.loading = true;
      this.errorMsg = null;
      this.render();

      try {
        const client = this.Supa.getClient();
        let created = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          const code = generateLeagueCode(6);
          const { data, error } = await client
            .from('leagues')
            .insert({
              code,
              name: leagueName,
              commissioner_id: this.userId,
              status: 'lobby',
              season_number: 1,
              current_week: 1,
              settings: {
                difficulty: this.createForm.difficulty,
                quarterLengthMin: this.createForm.quarterLengthMin,
              },
              league_state: {},
            })
            .select()
            .single();
          if (!error && data) {
            created = data;
            break;
          }
          if (error && error.code !== '23505') throw error;
        }
        if (!created) throw new Error('Could not generate a unique league code. Try again.');

        const { error: memErr } = await client.from('league_members').insert({
          league_id: created.id,
          user_id: this.userId,
          display_name: displayName,
          team_id: teamId,
          is_commissioner: true,
        });
        if (memErr) throw memErr;

        await this._openLeague(created.id);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.loading = false;
        this.render();
      }
    }

    async _handleLookupJoinCode() {
      const code = (this.joinCode || '').trim().toUpperCase();
      if (code.length < 4) {
        this.errorMsg = 'Enter a valid 6-character league code.';
        this.render();
        return;
      }
      this.loading = true;
      this.errorMsg = null;
      this.joinPreview = null;
      this.render();

      try {
        const client = this.Supa.getClient();
        const { data: lg, error: lgErr } = await client
          .from('leagues')
          .select('*')
          .eq('code', code)
          .maybeSingle();
        if (lgErr) throw lgErr;
        if (!lg) {
          throw new Error(`No open league found with code "${code}".`);
        }

        const { data: mems, error: memErr } = await client
          .from('league_members')
          .select('*')
          .eq('league_id', lg.id)
          .order('joined_at', { ascending: true });
        if (memErr) throw memErr;

        const existing = (mems || []).find((m) => m.user_id === this.userId);
        if (existing) {
          await this._openLeague(lg.id);
          return;
        }
        if (lg.status !== 'lobby') {
          throw new Error('This league has already started and is no longer accepting new teams.');
        }

        const taken = new Set((mems || []).map((m) => m.team_id));
        const firstOpen = this.League.TEAMS.find((t) => !taken.has(t.id));
        if (!firstOpen) {
          throw new Error('All 16 teams in this league are already claimed.');
        }

        this.joinPreview = { league: lg, members: mems || [] };
        this.joinForm.teamId = firstOpen.id;
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
      } finally {
        this.loading = false;
        this.render();
      }
    }

    async _handleConfirmJoin() {
      if (!this.joinPreview) return;
      const displayName = (this.joinForm.displayName || '').trim();
      const teamId = this.joinForm.teamId;
      if (!displayName) {
        this.errorMsg = 'Please enter your display name.';
        this.render();
        if (this.rootEl) this.rootEl.scrollTop = 0;
        return;
      }
      if (!teamId) {
        this.errorMsg = 'Please pick an available team.';
        this.render();
        return;
      }
      this._saveDisplayName(displayName);
      this.loading = true;
      this.errorMsg = null;
      this.render();

      try {
        const client = this.Supa.getClient();
        const { error } = await client.from('league_members').insert({
          league_id: this.joinPreview.league.id,
          user_id: this.userId,
          display_name: displayName,
          team_id: teamId,
          is_commissioner: false,
        });
        if (error) throw error;

        const lgId = this.joinPreview.league.id;
        this.joinPreview = null;
        await this._openLeague(lgId);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.loading = false;
        this.render();
      }
    }

    _advanceCpuDraftPicks(draft) {
      const humanTeams = new Set(this.members.map((m) => m.team_id));
      while (!draft.completed && draft.currentPickIdx < draft.pickOrder.length) {
        const slot = draft.pickOrder[draft.currentPickIdx];
        if (humanTeams.has(slot.teamId)) break;
        const pos = this.Engine.pickCpuPosition(draft, slot.teamId);
        if (!pos) break;
        this.Engine.makeDraftPick(draft, pos);
      }
    }

    async _handleStartAsyncDraft() {
      const lg = this.activeLeague;
      const myMem = this._getMyMember();
      if (!lg || !myMem || lg.commissioner_id !== this.userId) return;

      this.loading = true;
      this.errorMsg = null;
      this.statusMsg = 'Initializing 8-round async snake draft...';
      this.render();

      try {
        const client = this.Supa.getClient();
        const allTeamIds = this.League.TEAMS.map((t) => t.id);
        const draft = this.Engine.createDraftState(allTeamIds, myMem.team_id);
        this._advanceCpuDraftPicks(draft);

        const nextState = {
          ...(lg.league_state || {}),
          draft,
        };
        if (draft.completed) {
          nextState.rosters = draft.rosters;
        }

        const { error } = await client
          .from('leagues')
          .update({
            status: 'draft',
            league_state: nextState,
          })
          .eq('id', lg.id);
        if (error) throw error;

        this.lastDraftReveal = null;
        await this._openLeague(lg.id);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.statusMsg = null;
        this.loading = false;
        this.render();
      }
    }

    async _handleOnlineDraftPick(posId, forceCpuForCurrent = false) {
      const lg = this.activeLeague;
      if (!lg || lg.status !== 'draft') return;
      const rawDraft = lg.league_state && lg.league_state.draft;
      if (!rawDraft || rawDraft.completed) return;

      this._stopDraftPoll();
      this.loading = true;
      this.errorMsg = null;
      this.statusMsg = 'Submitting draft pick...';
      this.render();

      try {
        const draft = JSON.parse(JSON.stringify(rawDraft));
        const expectedIdx = draft.currentPickIdx;
        const slot = draft.pickOrder[expectedIdx];
        if (!slot) throw new Error('Draft is already complete.');

        const chosenPos = forceCpuForCurrent
          ? this.Engine.pickCpuPosition(draft, slot.teamId)
          : posId;
        if (!chosenPos) throw new Error('No valid position available for this pick.');

        const record = this.Engine.makeDraftPick(draft, chosenPos);
        if (!record) {
          throw new Error(
            draft.isOffseason
              ? 'That position is not eligible for this pick (you may need to fill a vacant gap first).'
              : 'That position has already been drafted for this team.'
          );
        }

        // Auto-pick consecutive CPU teams until the next human player is on the clock
        this._advanceCpuDraftPicks(draft);

        const client = this.Supa.getClient();
        const { data: nextState, error } = await client.rpc('submit_online_draft_pick', {
          p_league_id: lg.id,
          p_expected_pick_idx: expectedIdx,
          p_next_draft: draft,
        });
        if (error) throw error;

        this.activeLeague.league_state = nextState || { ...(lg.league_state || {}), draft };
        this.lastDraftReveal = record;
        this.statusMsg = draft.completed
          ? 'Draft complete! Check out the Power Rankings below.'
          : null;
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.statusMsg = null;
      } finally {
        this.loading = false;
        this.render();
        this._syncDraftPoll();
      }
    }

    async _handleStartOffseasonDraft() {
      const lg = this.activeLeague;
      const myMem = this._getMyMember();
      if (!lg || !myMem || lg.commissioner_id !== this.userId) return;

      this.loading = true;
      this.errorMsg = null;
      this.statusMsg = 'Initializing 4-round async offseason draft...';
      this.render();

      try {
        const client = this.Supa.getClient();
        const curState = lg.league_state && typeof lg.league_state === 'object' ? lg.league_state : {};
        let off = curState.offseason;
        if (!off || !off.retirements || !off.draftOrder) {
          const baseRosters = curState.rosters || {};
          const regSchedule = buildScheduleFromGames(this.games);
          off = {
            nextSeasonNumber: (lg.season_number || 1) + 1,
            retirements: this.Engine.rollOffseasonRetirements(baseRosters),
            draftOrder: this.Engine.computeOffseasonDraftOrder(regSchedule, curState.playoffs || null),
          };
        }

        const draft = this.Engine.createOffseasonDraftState(
          off.retirements.rosters,
          off.draftOrder,
          myMem.team_id
        );
        this._advanceCpuDraftPicks(draft);

        const nextState = {
          ...curState,
          offseason: off,
          draft,
        };
        if (draft.completed) {
          nextState.rosters = draft.rosters;
        }

        const { error } = await client
          .from('leagues')
          .update({
            status: 'draft',
            league_state: nextState,
          })
          .eq('id', lg.id);
        if (error) throw error;

        this.lastDraftReveal = null;
        await this._openLeague(lg.id);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.statusMsg = null;
        this.loading = false;
        this.render();
      }
    }

    async _handleStartSeason(useDraftedRosters = false) {
      const lg = this.activeLeague;
      if (!lg || lg.commissioner_id !== this.userId) return;

      this._stopDraftPoll();
      this.loading = true;
      this.errorMsg = null;
      this.statusMsg = 'Generating 16-week schedule...';
      this.render();

      try {
        const client = this.Supa.getClient();
        const allTeamIds = this.League.TEAMS.map((t) => t.id);
        const curState = lg.league_state && typeof lg.league_state === 'object' ? lg.league_state : {};
        const curDraft = curState.draft || null;
        const isOffseasonLaunch = Boolean(useDraftedRosters && curDraft && curDraft.isOffseason);
        const nextSeasonNumber = isOffseasonLaunch
          ? (curState.offseason && curState.offseason.nextSeasonNumber) || (lg.season_number || 1) + 1
          : lg.season_number || 1;
        const draftedRosters =
          useDraftedRosters && curDraft && curDraft.rosters ? curDraft.rosters : null;
        const rosters = draftedRosters || this.Engine.generateRandomizedRosters(allTeamIds);
        const schedule = this.League.generateSchedule();
        const humanTeams = new Set(this.members.map((m) => m.team_id));

        const gameRows = [];
        for (const wk of schedule) {
          for (const g of wk.games) {
            const isH2H = humanTeams.has(g.home) && humanTeams.has(g.away);
            gameRows.push({
              league_id: lg.id,
              season_number: nextSeasonNumber,
              week: wk.week,
              home_team_id: g.home,
              away_team_id: g.away,
              status: 'scheduled',
              is_h2h: isH2H,
              weather: g.weather || { mode: 'off', mph: 0 },
              box_score: {},
            });
          }
        }

        const { error: insErr } = await client.from('league_games').insert(gameRows);
        if (insErr) throw insErr;

        const nextLeagueState = {
          ...curState,
          rosters,
        };
        delete nextLeagueState.playoffs;
        delete nextLeagueState.offseason;
        delete nextLeagueState.draft;

        const { error: updErr } = await client
          .from('leagues')
          .update({
            status: 'regular_season',
            season_number: nextSeasonNumber,
            current_week: 1,
            league_state: nextLeagueState,
          })
          .eq('id', lg.id);
        if (updErr) throw updErr;

        this.hubTab = 'matchup';
        await this._openLeague(lg.id);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.statusMsg = null;
        this.loading = false;
        this.render();
      }
    }

    _localSaveKey(gameId) {
      return `qbGame.onlineLeagueSave.${gameId}`;
    }

    _compactMidGameSnapshot(snap) {
      if (!snap || typeof snap !== 'object') return null;
      const compactTurns = Array.isArray(snap.turnScores)
        ? snap.turnScores.slice(-200).map((t) => ({
            type: t.type,
            yards: t.yards || 0,
            yacYards: t.yacYards || 0,
            isTouchdown: Boolean(t.isTouchdown),
            isScramble: Boolean(t.isScramble),
          }))
        : [];
      return {
        ...snap,
        turnScores: compactTurns,
        savedAt: Date.now(),
      };
    }

    _loadLocalMidGameSave(gameId) {
      if (!gameId) return null;
      try {
        const raw = global.localStorage.getItem(this._localSaveKey(gameId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (_e) {
        return null;
      }
    }

    _saveLocalMidGameSave(gameId, snap) {
      if (!gameId || !snap) return;
      try {
        global.localStorage.setItem(this._localSaveKey(gameId), JSON.stringify(snap));
      } catch (_e) {
        // Ignore storage errors
      }
    }

    _clearLocalMidGameSave(gameId) {
      if (!gameId) return;
      try {
        global.localStorage.removeItem(this._localSaveKey(gameId));
      } catch (_e) {
        // Ignore storage errors
      }
    }

    _getSavedGameSnapshot(game) {
      if (!game || game.is_h2h || game.status === 'final') return null;
      const remoteSnap =
        game.box_score && game.box_score.savedSnapshot && typeof game.box_score.savedSnapshot === 'object'
          ? game.box_score.savedSnapshot
          : null;
      const localSnap = this._loadLocalMidGameSave(game.id);
      if (remoteSnap && localSnap) {
        return (localSnap.savedAt || 0) > (remoteSnap.savedAt || 0) ? localSnap : remoteSnap;
      }
      return remoteSnap || localSnap || null;
    }

    _launchMyWeekGame() {
      const lg = this.activeLeague;
      const myMem = this._getMyMember();
      if (!lg || !myMem || !global.qbGame) return;

      const weekGames = this.games.filter((g) => g.week === lg.current_week);
      const game = weekGames.find(
        (g) => g.home_team_id === myMem.team_id || g.away_team_id === myMem.team_id
      );
      if (!game || game.status === 'final') return;

      // Human vs Human league games use Same-Game Async Online Multiplayer!
      if (game.is_h2h && global.QBOnlineMatch) {
        if (!global.qbOnlineMatch) {
          global.qbOnlineMatch = new global.QBOnlineMatch.OnlineMatchController();
        }
        global.qbOnlineMatch.openForLeagueH2H({
          league: lg,
          game,
          members: this.members,
          onBack: () => {
            this._openLeague(lg.id);
          },
        });
        return;
      }

      const isUserHome = game.home_team_id === myMem.team_id;
      const oppId = isUserHome ? game.away_team_id : game.home_team_id;
      const homeTeam = this.League.getTeam(game.home_team_id);
      const rosters = this._getEffectiveRosters(lg);
      const settings = lg.settings || {};

      const userOffMod =
        rosters[myMem.team_id] && rosters[oppId]
          ? this.Engine.computeMatchupModifiers(rosters[myMem.team_id], rosters[oppId])
          : null;
      const cpuOffMod =
        rosters[oppId] && rosters[myMem.team_id]
          ? this.Engine.computeMatchupModifiers(rosters[oppId], rosters[myMem.team_id])
          : null;

      const isPlayoffGame = lg.status === 'playoffs' || game.week > 16;
      const isSuperbOwl = isPlayoffGame && game.week === 20;
      const theme = isSuperbOwl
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

      const client = this.Supa.getClient();
      const existingBox = game.box_score && typeof game.box_score === 'object' ? game.box_score : {};
      const latestBoxScore = { ...existingBox };
      const liveDriveLog =
        existingBox.live && Array.isArray(existingBox.live.driveLog)
          ? existingBox.live.driveLog.slice(-10)
          : [];
      let livePlayNum =
        existingBox.live && existingBox.live.lastPlay && existingBox.live.lastPlay.playNumber
          ? Number(existingBox.live.lastPlay.playNumber) || 0
          : 0;
      let pendingSavePromise = null;

      // Mark game as live right away so league mates can Look In
      client
        .from('league_games')
        .update({ status: 'in_progress' })
        .eq('id', game.id)
        .eq('status', 'scheduled')
        .then(() => {})
        .catch(() => {});

      const formatClk = (sec) => {
        const s = Math.max(0, Math.ceil(sec || 0));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${m}:${r < 10 ? '0' : ''}${r}`;
      };

      const savedSnap = this._getSavedGameSnapshot(game);

      const ctx = {
        quarterDuration: (settings.quarterLengthMin || 10) * 60,
        isPlayoff: isPlayoffGame,
        isSuperbOwl,
        isUserHome,
        isNeutralSite: isSuperbOwl,
        difficulty: settings.difficulty || 'easy',
        weather: game.weather || { mode: 'off', mph: 0 },
        userOffMod,
        cpuOffMod,
        theme,
        onPlayComplete: (lastPlay, liveSnap) => {
          livePlayNum += 1;
          const hScore = isUserHome ? liveSnap.playerScore : liveSnap.cpuScore;
          const aScore = isUserHome ? liveSnap.cpuScore : liveSnap.playerScore;
          const enriched = {
            ...lastPlay,
            playNumber: livePlayNum,
            offenseName: myMem.display_name,
            offenseSide: isUserHome ? 'home' : 'away',
          };
          liveDriveLog.push({
            num: livePlayNum,
            downDist: lastPlay.downDist || '',
            label: lastPlay.label || lastPlay.type,
            yards: lastPlay.yards || 0,
            clock: `Q${lastPlay.quarter || 1} ${formatClk(lastPlay.clockSec)}`,
          });
          if (liveDriveLog.length > 10) liveDriveLog.shift();

          latestBoxScore.live = {
            quarter: liveSnap.quarter || 1,
            clockSec: Math.max(0, Math.round(liveSnap.clockSec || 0)),
            down: liveSnap.down || 1,
            yardsToGo: liveSnap.yardsToGo || 10,
            yardLine: Math.round(liveSnap.yardLine || 25),
            homeScore: hScore,
            awayScore: aScore,
            offenseTeamId: myMem.team_id,
            offenseName: myMem.display_name,
            lastPlay: enriched,
            driveLog: liveDriveLog.slice(),
          };
          game.status = 'in_progress';
          game.home_score = hScore;
          game.away_score = aScore;
          game.box_score = { ...latestBoxScore };

          pendingSavePromise = client
            .from('league_games')
            .update({
              status: 'in_progress',
              home_score: hScore,
              away_score: aScore,
              box_score: { ...latestBoxScore },
            })
            .eq('id', game.id)
            .then(() => {})
            .catch(() => {});
        },
        onSaveProgress: (snap) => {
          const compact = this._compactMidGameSnapshot(snap);
          if (!compact) return;
          this._saveLocalMidGameSave(game.id, compact);

          const hScore = isUserHome ? compact.playerScore || 0 : compact.cpuScore || 0;
          const aScore = isUserHome ? compact.cpuScore || 0 : compact.playerScore || 0;
          latestBoxScore.savedSnapshot = compact;
          latestBoxScore.live = {
            ...(latestBoxScore.live || {}),
            quarter: compact.quarter || 1,
            clockSec: Math.max(0, Math.round(compact.clockSec || 0)),
            down: compact.down || 1,
            yardsToGo: compact.yardsToGo || 10,
            yardLine: Math.round(compact.yardLine || 25),
            homeScore: hScore,
            awayScore: aScore,
            offenseTeamId: myMem.team_id,
            offenseName: myMem.display_name,
          };
          game.status = 'in_progress';
          game.home_score = hScore;
          game.away_score = aScore;
          game.box_score = { ...latestBoxScore };

          pendingSavePromise = client
            .from('league_games')
            .update({
              status: 'in_progress',
              home_score: hScore,
              away_score: aScore,
              box_score: { ...latestBoxScore },
            })
            .eq('id', game.id)
            .then(() => {})
            .catch(() => {});
        },
        onAbort: async () => {
          if (pendingSavePromise) {
            try {
              await pendingSavePromise;
            } catch (_e) {
              // Ignore transient save errors
            }
          }
          this.overlayEl.classList.remove('hidden');
          const menuEl = document.getElementById('menu-overlay');
          if (menuEl) menuEl.classList.add('hidden');
          this._openLeague(lg.id);
        },
        onComplete: (res) => {
          this._submitGameResult(lg, game, myMem, isUserHome, res);
        },
      };

      if (savedSnap && typeof global.qbGame.resumeSeasonGame === 'function') {
        global.qbGame.resumeSeasonGame(ctx, savedSnap);
      } else {
        global.qbGame.startSeasonGame(ctx);
      }
    }

    async _openLookIn(gameId) {
      const lg = this.activeLeague;
      if (!lg) return;
      const g = this.games.find((x) => x.id === gameId);
      if (!g) return;

      // H2H games already have a full Same-Game Async Match room with Watcher mode!
      if (g.is_h2h && global.QBOnlineMatch) {
        if (!global.qbOnlineMatch) {
          global.qbOnlineMatch = new global.QBOnlineMatch.OnlineMatchController();
        }
        global.qbOnlineMatch.openForLeagueH2H({
          league: lg,
          game: g,
          members: this.members,
          onBack: () => {
            this._openLeague(lg.id);
          },
        });
        return;
      }

      this._stopDraftPoll();
      this.lookInGameId = gameId;
      this.view = 'lookin';
      this.render();
      this._startLookInPoll();
    }

    _startLookInPoll() {
      if (this.lookInPollTimer) {
        clearInterval(this.lookInPollTimer);
        this.lookInPollTimer = null;
      }
      if (this.view !== 'lookin' || !this.lookInGameId) return;
      this.lookInPollTimer = setInterval(async () => {
        if (document.hidden || this.view !== 'lookin' || !this.lookInGameId) return;
        try {
          const client = this.Supa.getClient();
          const { data, error } = await client
            .from('league_games')
            .select('*')
            .eq('id', this.lookInGameId)
            .single();
          if (error || !data) return;
          const idx = this.games.findIndex((x) => x.id === data.id);
          if (idx >= 0) this.games[idx] = data;
          this.render();
          if (data.status === 'final') {
            clearInterval(this.lookInPollTimer);
            this.lookInPollTimer = null;
          }
        } catch (_e) {
          // Ignore transient poll errors
        }
      }, 5000);
    }

    async _submitGameResult(lg, game, myMem, isUserHome, res) {
      this.overlayEl.classList.remove('hidden');
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');

      this.loading = true;
      this.errorMsg = null;
      this.statusMsg = 'Uploading game result to league...';
      this.render();

      try {
        const client = this.Supa.getClient();
        // Fetch latest game row to avoid overwriting an H2H opponent's simultaneous submission
        const { data: fresh, error: fetchErr } = await client
          .from('league_games')
          .select('*')
          .eq('id', game.id)
          .single();
        if (fetchErr) throw fetchErr;

        const existingBox = (fresh && fresh.box_score) || {};
        let patch;

        if (fresh.is_h2h) {
          // Async H2H: each player submits their own offensive score against the other's defense
          const nextHomeScore = isUserHome ? res.userScore : fresh.home_score;
          const nextAwayScore = isUserHome ? fresh.away_score : res.userScore;
          const nextHomeSub = isUserHome ? this.userId : fresh.home_submitted_by;
          const nextAwaySub = isUserHome ? fresh.away_submitted_by : this.userId;
          const bothDone = Boolean(nextHomeSub && nextAwaySub);

          patch = {
            home_score: nextHomeScore,
            away_score: nextAwayScore,
            home_submitted_by: nextHomeSub,
            away_submitted_by: nextAwaySub,
            status: bothDone ? 'final' : 'in_progress',
            box_score: {
              ...existingBox,
              [isUserHome ? 'home' : 'away']: res.userBox || {},
            },
          };
        } else {
          // Human vs CPU: both scores finalize immediately
          patch = {
            home_score: isUserHome ? res.userScore : res.oppScore,
            away_score: isUserHome ? res.oppScore : res.userScore,
            home_submitted_by: isUserHome ? this.userId : null,
            away_submitted_by: isUserHome ? null : this.userId,
            status: 'final',
            box_score: {
              home: isUserHome ? res.userBox || {} : res.oppBox || {},
              away: isUserHome ? res.oppBox || {} : res.userBox || {},
            },
          };
        }

        const { error: updErr } = await client
          .from('league_games')
          .update(patch)
          .eq('id', game.id);
        if (updErr) throw updErr;

        this._clearLocalMidGameSave(game.id);

        this.statusMsg = fresh.is_h2h && patch.status !== 'final'
          ? 'Score uploaded! Waiting for your opponent to play their half.'
          : 'Final score uploaded to the league!';
        await this._openLeague(lg.id);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.statusMsg = null;
        this.loading = false;
        this.render();
      }
    }

    async _handleAdvanceWeek() {
      const lg = this.activeLeague;
      if (!lg || lg.commissioner_id !== this.userId) return;

      this.loading = true;
      this.errorMsg = null;
      this.statusMsg = `Simulating remaining Week ${lg.current_week} games...`;
      this.render();

      try {
        const client = this.Supa.getClient();
        const rosters = this._getEffectiveRosters(lg);
        const qMin = (lg.settings && lg.settings.quarterLengthMin) || 10;
        const wkGames = this.games.filter(
          (g) => g.week === lg.current_week && g.status !== 'final'
        );

        const isPlayoffRound = lg.status === 'playoffs' || lg.current_week > 16;
        for (const g of wkGames) {
          const sim = this.Engine.simulateCpuGame(g.home_team_id, g.away_team_id, rosters, {
            quarterLengthMin: qMin,
            weather: g.weather,
            isPlayoff: isPlayoffRound,
          });
          // Preserve any half-submitted H2H score if commissioner forces advance
          const homeScore = g.home_submitted_by && g.home_score != null ? g.home_score : sim.homeScore;
          const awayScore = g.away_submitted_by && g.away_score != null ? g.away_score : sim.awayScore;
          const { error } = await client
            .from('league_games')
            .update({
              home_score: homeScore,
              away_score: awayScore,
              status: 'final',
              box_score: {
                home: (g.box_score && g.box_score.home) || sim.homeBox || {},
                away: (g.box_score && g.box_score.away) || sim.awayBox || {},
              },
            })
            .eq('id', g.id);
          if (error) throw error;
          g.home_score = homeScore;
          g.away_score = awayScore;
          g.status = 'final';
        }

        const humanTeamIds = new Set(this.members.map((m) => m.team_id));
        const insertPlayoffRoundGames = async (poGames, weekNum) => {
          if (!poGames || poGames.length === 0) return;
          const rows = poGames.map((pg) => ({
            league_id: lg.id,
            season_number: lg.season_number || 1,
            week: weekNum,
            home_team_id: pg.home,
            away_team_id: pg.away,
            is_h2h: humanTeamIds.has(pg.home) && humanTeamIds.has(pg.away),
            status: 'scheduled',
            weather: pg.weather || { mode: 'off', mph: 0 },
            box_score: {},
          }));
          const { error: insErr } = await client.from('league_games').insert(rows);
          if (insErr) throw insErr;
        };

        const curState = lg.league_state && typeof lg.league_state === 'object' ? lg.league_state : {};

        if (!isPlayoffRound && lg.current_week < 16) {
          const { error: lgErr } = await client
            .from('leagues')
            .update({
              current_week: lg.current_week + 1,
              status: 'regular_season',
            })
            .eq('id', lg.id);
          if (lgErr) throw lgErr;
          this.statusMsg = `Advanced to Week ${lg.current_week + 1}!`;
        } else if (!isPlayoffRound && lg.current_week >= 16) {
          // Regular season complete -> create 12-team playoffs & Week 17 Wild Card games!
          const regSchedule = buildScheduleFromGames(this.games);
          const po = this.Engine.createPlayoffs(regSchedule);
          await insertPlayoffRoundGames(po.rounds[1], 17);
          const nextState = { ...curState, playoffs: po };
          const { error: lgErr } = await client
            .from('leagues')
            .update({
              current_week: 17,
              status: 'playoffs',
              league_state: nextState,
            })
            .eq('id', lg.id);
          if (lgErr) throw lgErr;
          this.statusMsg = 'Playoffs have begun! Wild Card Round is live!';
        } else {
          // Advance playoff round (Weeks 17..20)
          const po = curState.playoffs ? JSON.parse(JSON.stringify(curState.playoffs)) : null;
          if (!po) {
            const { error: lgErr } = await client
              .from('leagues')
              .update({ status: 'complete' })
              .eq('id', lg.id);
            if (lgErr) throw lgErr;
            this.statusMsg = 'Season complete!';
          } else {
            const rNum = po.round || Math.max(1, lg.current_week - 16);
            const roundDbGames = this.games.filter((g) => g.week === 16 + rNum);
            const rGames = po.rounds[rNum] || [];
            for (const pg of rGames) {
              const dbG = roundDbGames.find(
                (x) => x.home_team_id === pg.home && x.away_team_id === pg.away
              );
              if (dbG && dbG.status === 'final') {
                pg.played = true;
                pg.homeScore = dbG.home_score ?? 0;
                pg.awayScore = dbG.away_score ?? 0;
                const homeWon = pg.homeScore >= pg.awayScore;
                pg.winner = homeWon ? pg.home : pg.away;
                pg.winnerSeed = homeWon ? pg.homeSeed : pg.awaySeed;
              }
            }
            this.Engine.advancePlayoffsIfRoundComplete(po);
            const nextState = { ...curState, playoffs: po };
            if (po.champion) {
              const regSchedule = buildScheduleFromGames(this.games);
              const baseRosters = curState.rosters || {};
              const retirements = this.Engine.rollOffseasonRetirements(baseRosters);
              const draftOrder = this.Engine.computeOffseasonDraftOrder(regSchedule, po);
              const seasonNum = lg.season_number || 1;
              const owlGame = po.rounds && po.rounds[4] && po.rounds[4][0];
              const champTeam = this.League.getTeam(po.champion);
              const champOwner = this._memberByTeam(po.champion);
              const owlScore = owlGame
                ? `${this.League.getTeam(owlGame.away).abbr} ${owlGame.awayScore}–${owlGame.homeScore} ${this.League.getTeam(owlGame.home).abbr}`
                : '';
              const prevTrophies = Array.isArray(curState.trophyCase) ? curState.trophyCase.slice() : [];
              if (!prevTrophies.some((t) => t.seasonNumber === seasonNum)) {
                prevTrophies.push({
                  seasonNumber: seasonNum,
                  championTeamId: po.champion,
                  championOwner: champOwner ? champOwner.display_name : 'CPU',
                  owlScore,
                  completedAt: Date.now(),
                });
              }
              nextState.trophyCase = prevTrophies;
              nextState.offseason = {
                nextSeasonNumber: seasonNum + 1,
                retirements,
                draftOrder,
              };
              const { error: lgErr } = await client
                .from('leagues')
                .update({
                  status: 'complete',
                  league_state: nextState,
                })
                .eq('id', lg.id);
              if (lgErr) throw lgErr;
              this.statusMsg = `🏆 ${champTeam.fullName} win the Superb Owl! Offseason retirements are ready.`;
            } else {
              const nextWeek = 16 + po.round;
              await insertPlayoffRoundGames(po.rounds[po.round], nextWeek);
              const { error: lgErr } = await client
                .from('leagues')
                .update({
                  current_week: nextWeek,
                  status: 'playoffs',
                  league_state: nextState,
                })
                .eq('id', lg.id);
              if (lgErr) throw lgErr;
              this.statusMsg = `Advanced to ${this._playoffRoundName(po.round)}!`;
            }
          }
        }
        await this._openLeague(lg.id);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.statusMsg = null;
        this.loading = false;
        this.render();
      }
    }

    // =========================================================================
    // RENDERING
    // =========================================================================
    render() {
      if (!this.rootEl) return;
      if (this.view === 'home') this._renderHome();
      else if (this.view === 'create') this._renderCreate();
      else if (this.view === 'join') this._renderJoin();
      else if (this.view === 'lobby') this._renderLobby();
      else if (this.view === 'draft') this._renderDraft();
      else if (this.view === 'lookin') this._renderLookIn();
      else if (this.view === 'hub') this._renderHub();
    }

    _bannerHtml() {
      let html = '';
      if (this.errorMsg) {
        html += `<div class="online-alert error">${escapeHtml(this.errorMsg)}</div>`;
      }
      if (this.statusMsg) {
        html += `<div class="online-alert info">${escapeHtml(this.statusMsg)}</div>`;
      }
      if (this.loading) {
        html += `<div class="online-alert loading">Syncing with Supabase...</div>`;
      }
      return html;
    }

    async _handleRenameUser(newName) {
      this.loading = true;
      this.errorMsg = null;
      this.statusMsg = null;
      this.render();
      try {
        const clean = await this.Supa.renameOnlineUser(this.userId, newName);
        this.createForm.displayName = clean;
        this.joinForm.displayName = clean;
        this.editingProfile = false;
        await this._loadMyLeagues();
        this._setStatus(`Renamed online user to "${clean}" across all leagues & matches!`);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
      } finally {
        this.loading = false;
        this.render();
      }
    }

    _renderHome() {
      const isMyDraftPick = (league, member) => {
        if (league.status !== 'draft') return false;
        const d = league.league_state && league.league_state.draft;
        if (!d || d.completed) return false;
        const slot = d.pickOrder && d.pickOrder[d.currentPickIdx];
        return Boolean(slot && slot.teamId === member.team_id);
      };

      const sortedLeagues = this.myLeagues.slice().sort((a, b) => {
        const rank = (item) => {
          if (isMyDraftPick(item.league, item.member)) return 0;
          if (item.league.status === 'regular_season' || item.league.status === 'playoffs') return 1;
          if (item.league.status === 'draft') return 2;
          if (item.league.status === 'lobby') return 3;
          return 4;
        };
        return rank(a) - rank(b);
      });

      const leaguesHtml =
        sortedLeagues.length === 0
          ? `<div class="season-slot-empty">You haven't joined an online league yet. Create a league to get an invite code, or join a friend's league below!</div>`
          : sortedLeagues
              .map(({ league, member }) => {
                const team = this.League.getTeam(member.team_id);
                const myPick = isMyDraftPick(league, member);
                const sNum = league.season_number || 1;
                const dObj = league.league_state && league.league_state.draft;
                const isOffDraft = Boolean(dObj && dObj.isOffseason);
                const stage =
                  league.status === 'lobby'
                    ? 'LOBBY (WAITING TO START)'
                    : league.status === 'draft'
                    ? myPick
                      ? 'YOUR PICK ON THE CLOCK!'
                      : isOffDraft
                      ? `S${sNum + 1} OFFSEASON DRAFT IN PROGRESS`
                      : 'ASYNC SNAKE DRAFT IN PROGRESS'
                    : league.status === 'playoffs'
                    ? `S${sNum} PLAYOFFS • ${this._playoffRoundName(Math.max(1, (league.current_week || 17) - 16))}`
                    : league.status === 'complete'
                    ? `SEASON ${sNum} COMPLETE • OFFSEASON`
                    : `S${sNum} • WEEK ${league.current_week} OF 16`;
                return `
                  <div class="season-slot-card ${myPick ? 'online-my-turn-card' : ''}">
                    <div class="season-slot-head">
                      <span class="season-slot-num">${escapeHtml(league.name)}</span>
                      ${myPick ? '<span class="season-pill green">YOUR PICK!</span>' : `<span class="season-pill gold">CODE: ${escapeHtml(league.code)}</span>`}
                    </div>
                    <div class="season-slot-active">
                      <div class="season-slot-logo">${this.League.getTeamLogoSvg(team.id, 44)}</div>
                      <div class="season-slot-meta">
                        <div class="season-slot-team">${escapeHtml(team.fullName)}</div>
                        <div class="season-slot-sub">${stage} • ${escapeHtml(member.display_name)}${member.is_commissioner ? ' (COMMISH)' : ''}</div>
                      </div>
                    </div>
                    <div class="season-slot-actions">
                      <button class="season-btn primary" data-ol-action="open-league" data-league-id="${league.id}">OPEN LEAGUE</button>
                    </div>
                  </div>
                `;
              })
              .join('');

      const curName = this._loadDisplayName() || 'Set Name';
      const profileEditorHtml = this.editingProfile
        ? `
          <div class="online-profile-bar">
            <span class="online-profile-label">ONLINE NAME:</span>
            <input id="ol-profile-name" class="online-input online-profile-input" type="text" maxlength="24" value="${escapeHtml(this._loadDisplayName())}" placeholder="Set your display name" />
            <button class="season-btn primary" data-ol-action="save-profile-name" ${this.loading ? 'disabled' : ''}>SAVE</button>
            <button class="season-btn" data-ol-action="toggle-profile-edit">CANCEL</button>
          </div>
        `
        : '';

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">ONLINE MULTIPLAYER HUB</div>
            <h2 class="season-heading">ONLINE</h2>
          </div>
          <div class="online-top-actions">
            <button class="online-profile-pill" data-ol-action="toggle-profile-edit" title="Rename online user">👤 ${escapeHtml(curName)} ✎</button>
            <button class="hud-btn" data-ol-action="refresh-home">REFRESH</button>
            <button class="hud-btn menu-back-btn" data-ol-action="back-solo">← HOME</button>
          </div>
        </div>
        <div class="online-hub-switcher" role="tablist" aria-label="Online Mode">
          <button type="button" class="online-hub-tab" data-ol-action="switch-1v1" role="tab" aria-selected="false">⚡ 1V1 MATCHES</button>
          <button type="button" class="online-hub-tab active" role="tab" aria-selected="true">🌐 SHARED LEAGUES</button>
        </div>
        ${profileEditorHtml}
        ${this._bannerHtml()}
        <div class="online-action-bar">
          <button class="season-btn primary" data-ol-action="go-create" ${this.loading ? 'disabled' : ''}>+ CREATE LEAGUE</button>
          <button class="season-btn" data-ol-action="go-join" ${this.loading ? 'disabled' : ''}>JOIN WITH CODE</button>
        </div>
        <div class="season-slot-list">${leaguesHtml}</div>
      `;

      this.rootEl.querySelectorAll('[data-ol-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.olAction;
          if (act === 'back-solo') {
            this._stopDraftPoll();
            if (typeof this.onBackToSolo === 'function') this.onBackToSolo();
          } else if (act === 'switch-1v1') {
            this._stopDraftPoll();
            if (global.QBOnlineMatch) {
              if (!global.qbOnlineMatch) {
                global.qbOnlineMatch = new global.QBOnlineMatch.OnlineMatchController();
              }
              global.qbOnlineMatch.open(null);
            }
          } else if (act === 'refresh-home') {
            this.open();
          } else if (act === 'toggle-profile-edit') {
            this.editingProfile = !this.editingProfile;
            this.render();
          } else if (act === 'go-create') {
            this.errorMsg = null;
            this.statusMsg = null;
            this.view = 'create';
            this.render();
          } else if (act === 'go-join') {
            this.errorMsg = null;
            this.statusMsg = null;
            this.joinPreview = null;
            this.view = 'join';
            this.render();
          } else if (act === 'open-league') {
            this._openLeague(btn.dataset.leagueId);
          } else if (act === 'save-profile-name') {
            const inp = this.rootEl.querySelector('#ol-profile-name');
            this._handleRenameUser(inp ? inp.value : '');
          }
        });
      });
    }

    _renderTeamPickerGrid(selectedTeamId, takenMap = {}) {
      return `
        <div class="online-team-grid">
          ${this.League.TEAMS.map((t) => {
            const owner = takenMap[t.id];
            const isSel = selectedTeamId === t.id && !owner;
            return `
              <button
                type="button"
                class="online-team-btn ${isSel ? 'active' : ''} ${owner ? 'taken' : ''}"
                style="border-left:3px solid ${t.primary};"
                data-pick-team="${t.id}"
                ${owner ? 'disabled' : ''}
              >
                <span class="online-team-logo">${this.League.getTeamLogoSvg(t.id, 26)}</span>
                <span class="online-team-name">${escapeHtml(t.city)} ${escapeHtml(t.name)}</span>
                ${owner ? `<span class="online-team-owner">${escapeHtml(owner)}</span>` : ''}
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    _renderCreate() {
      const f = this.createForm;
      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">ONLINE LEAGUE</div>
            <h2 class="season-heading">CREATE SHARED LEAGUE</h2>
          </div>
          <button class="hud-btn menu-back-btn" data-ol-action="back-home">← BACK</button>
        </div>
        ${this._bannerHtml()}
        <div class="online-form-grid">
          <label class="online-field">
            <span>LEAGUE NAME</span>
            <input id="ol-league-name" class="online-input" type="text" maxlength="40" value="${escapeHtml(f.leagueName)}" placeholder="e.g. Midwest Boys" />
          </label>
          <label class="online-field">
            <span>YOUR DISPLAY NAME</span>
            <input id="ol-display-name" class="online-input" type="text" maxlength="24" value="${escapeHtml(f.displayName)}" placeholder="e.g. Dave" />
          </label>
          <label class="online-field">
            <span>DIFFICULTY</span>
            <select id="ol-difficulty" class="online-input">
              <option value="easy" ${f.difficulty === 'easy' ? 'selected' : ''}>EASY</option>
              <option value="medium" ${f.difficulty === 'medium' ? 'selected' : ''}>MEDIUM</option>
              <option value="hard" ${f.difficulty === 'hard' ? 'selected' : ''}>HARD</option>
            </select>
          </label>
          <label class="online-field">
            <span>QUARTER LENGTH</span>
            <select id="ol-qtr-len" class="online-input">
              <option value="5" ${f.quarterLengthMin === 5 ? 'selected' : ''}>5 MIN</option>
              <option value="10" ${f.quarterLengthMin === 10 ? 'selected' : ''}>10 MIN</option>
              <option value="15" ${f.quarterLengthMin === 15 ? 'selected' : ''}>15 MIN</option>
            </select>
          </label>
        </div>
        <div class="online-subhead">CLAIM YOUR TEAM</div>
        ${this._renderTeamPickerGrid(f.teamId)}
        <div class="season-slot-actions" style="margin-top:12px;">
          <button class="season-btn primary" data-ol-action="submit-create" ${this.loading ? 'disabled' : ''}>CREATE LEAGUE &amp; GET CODE</button>
        </div>
      `;

      const nameEl = this.rootEl.querySelector('#ol-league-name');
      const dispEl = this.rootEl.querySelector('#ol-display-name');
      const diffEl = this.rootEl.querySelector('#ol-difficulty');
      const qtrEl = this.rootEl.querySelector('#ol-qtr-len');
      if (nameEl) nameEl.addEventListener('input', () => { this.createForm.leagueName = nameEl.value; });
      if (dispEl) dispEl.addEventListener('input', () => { this.createForm.displayName = dispEl.value; });
      if (diffEl) diffEl.addEventListener('change', () => { this.createForm.difficulty = diffEl.value; });
      if (qtrEl) qtrEl.addEventListener('change', () => { this.createForm.quarterLengthMin = Number(qtrEl.value) || 10; });

      this.rootEl.querySelectorAll('[data-pick-team]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.createForm.teamId = btn.dataset.pickTeam;
          this.render();
        });
      });

      this.rootEl.querySelectorAll('[data-ol-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.olAction;
          if (act === 'back-home') {
            this.view = 'home';
            this.render();
          } else if (act === 'submit-create') {
            this._handleCreateLeague();
          }
        });
      });
    }

    _renderJoin() {
      const preview = this.joinPreview;
      let previewHtml = '';
      if (preview) {
        const takenMap = {};
        for (const m of preview.members) takenMap[m.team_id] = m.display_name;
        const pickedTeam = this.League.getTeam(this.joinForm.teamId);
        previewHtml = `
          <div class="online-preview-box">
            <div class="online-preview-title">${escapeHtml(preview.league.name)} • CODE ${escapeHtml(preview.league.code)}</div>
            <div class="online-preview-sub">${preview.members.length} player${preview.members.length === 1 ? '' : 's'} in lobby • ${(preview.league.settings && preview.league.settings.difficulty ? preview.league.settings.difficulty.toUpperCase() : 'EASY')} • ${(preview.league.settings && preview.league.settings.quarterLengthMin) || 10}m QTR</div>
          </div>
          <div class="online-form-grid" style="margin-top:10px;align-items:end;">
            <label class="online-field">
              <span>YOUR DISPLAY NAME</span>
              <input id="ol-join-name" class="online-input" type="text" maxlength="24" value="${escapeHtml(this.joinForm.displayName)}" placeholder="e.g. Alex" />
            </label>
            <button class="season-btn primary" data-ol-action="confirm-join" ${this.loading ? 'disabled' : ''}>JOIN AS ${pickedTeam ? pickedTeam.abbr : 'TEAM'}</button>
          </div>
          <div class="online-subhead">PICK AN AVAILABLE TEAM (SELECTED: ${pickedTeam ? escapeHtml(pickedTeam.fullName) : 'NONE'})</div>
          ${this._renderTeamPickerGrid(this.joinForm.teamId, takenMap)}
          <div class="season-slot-actions" style="margin-top:12px;">
            <button class="season-btn primary" data-ol-action="confirm-join" ${this.loading ? 'disabled' : ''}>JOIN LEAGUE</button>
          </div>
        `;
      }

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">ONLINE LEAGUE</div>
            <h2 class="season-heading">JOIN WITH CODE</h2>
          </div>
          <button class="hud-btn menu-back-btn" data-ol-action="back-home">← BACK</button>
        </div>
        ${this._bannerHtml()}
        <div class="online-join-row">
          <input id="ol-join-code" class="online-input online-code-input" type="text" maxlength="12" value="${escapeHtml(this.joinCode)}" placeholder="ENTER 6-CHAR CODE (E.G. CURDS7)" />
          <button class="season-btn primary" data-ol-action="lookup-code" ${this.loading ? 'disabled' : ''}>FIND LEAGUE</button>
        </div>
        ${previewHtml}
      `;

      const codeEl = this.rootEl.querySelector('#ol-join-code');
      if (codeEl) {
        codeEl.addEventListener('input', () => {
          this.joinCode = codeEl.value.toUpperCase();
        });
      }
      const nameEl = this.rootEl.querySelector('#ol-join-name');
      if (nameEl) {
        nameEl.addEventListener('input', () => {
          this.joinForm.displayName = nameEl.value;
        });
      }
      this.rootEl.querySelectorAll('[data-pick-team]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.joinForm.teamId = btn.dataset.pickTeam;
          this.render();
        });
      });
      this.rootEl.querySelectorAll('[data-ol-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.olAction;
          if (act === 'back-home') {
            this.view = 'home';
            this.render();
          } else if (act === 'lookup-code') {
            this._handleLookupJoinCode();
          } else if (act === 'confirm-join') {
            this._handleConfirmJoin();
          }
        });
      });
    }

    _renderLobby() {
      const lg = this.activeLeague;
      if (!lg) return;
      const isCommish = lg.commissioner_id === this.userId;
      const settings = lg.settings || {};

      const memberRows = this.members
        .map((m) => {
          const team = this.League.getTeam(m.team_id);
          return `
            <div class="online-member-row">
              <div class="online-member-left">
                ${this.League.getTeamLogoSvg(team.id, 34)}
                <div>
                  <div class="online-member-name">${escapeHtml(m.display_name)}${m.is_commissioner ? ' <span class="season-pill gold">COMMISH</span>' : ''}</div>
                  <div class="online-member-team">${escapeHtml(team.fullName)}</div>
                </div>
              </div>
              <span class="season-pill">READY</span>
            </div>
          `;
        })
        .join('');

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">LEAGUE LOBBY • ${(settings.difficulty || 'easy').toUpperCase()} • ${settings.quarterLengthMin || 10}m QTR</div>
            <h2 class="season-heading">${escapeHtml(lg.name)}</h2>
          </div>
          <div class="online-top-actions">
            <button class="hud-btn" data-ol-action="refresh-lobby">REFRESH</button>
            <button class="hud-btn menu-back-btn" data-ol-action="back-home">← LEAGUES</button>
          </div>
        </div>
        ${this._bannerHtml()}
        <div class="online-code-banner">
          <div>
            <div class="online-code-label">SHARE THIS INVITE CODE OR LINK WITH FRIENDS</div>
            <div class="online-code-big">${escapeHtml(lg.code)}</div>
          </div>
          <div class="online-top-actions">
            <button class="season-btn primary" data-ol-action="share-link">SHARE LINK</button>
            <button class="season-btn" data-ol-action="copy-code">COPY CODE</button>
          </div>
        </div>
        <div class="online-subhead">JOINED PLAYERS (${this.members.length} / 16) — REMAINING TEAMS ARE CPU</div>
        <div class="online-member-list">${memberRows}</div>
        <div class="season-slot-actions" style="margin-top:14px;">
          ${
            isCommish
              ? `
                <button class="season-btn primary" data-ol-action="start-draft" ${this.loading ? 'disabled' : ''}>START ASYNC SNAKE DRAFT</button>
                <button class="season-btn" data-ol-action="start-season" ${this.loading ? 'disabled' : ''}>QUICK START (RANDOM ROSTERS)</button>
              `
              : `<div class="online-wait-note">Waiting for the commissioner to start the draft or season... Tap REFRESH to check!</div>`
          }
        </div>
      `;

      this.rootEl.querySelectorAll('[data-ol-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.olAction;
          if (act === 'back-home') {
            this.open();
          } else if (act === 'refresh-lobby') {
            this._openLeague(lg.id);
          } else if (act === 'share-link') {
            this._shareLeagueLink(lg.code, lg.name);
          } else if (act === 'copy-code') {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(lg.code).then(() => {
                this._setStatus(`Copied invite code ${lg.code}!`);
                this.render();
              }).catch(() => {});
            }
          } else if (act === 'start-draft') {
            this._handleStartAsyncDraft();
          } else if (act === 'start-season') {
            this._handleStartSeason(false);
          }
        });
      });
    }

    _renderDraft() {
      const lg = this.activeLeague;
      const myMem = this._getMyMember();
      if (!lg || !myMem) return;
      const draft = lg.league_state && lg.league_state.draft;
      if (!draft) {
        this._openLeague(lg.id);
        return;
      }
      const isCommish = lg.commissioner_id === this.userId;
      const isOff = Boolean(draft.isOffseason);
      const totalRounds = draft.totalRounds || (isOff ? 4 : 8);
      const totalPicks = draft.pickOrder ? draft.pickOrder.length : totalRounds * 16;
      const nextSeasonNum = isOff
        ? (lg.league_state && lg.league_state.offseason && lg.league_state.offseason.nextSeasonNumber) ||
          (lg.season_number || 1) + 1
        : lg.season_number || 1;

      if (draft.completed) {
        const rankings = this.League.TEAMS.map((t) => {
          const r = draft.rosters[t.id] || {};
          const ovr = this.Engine.computeTeamOverall(r);
          const off = this.Engine.computeSideOverall(r, 'OFF');
          const def = this.Engine.computeSideOverall(r, 'DEF');
          let rankSum = 0;
          for (const p of this.Engine.POSITIONS) {
            rankSum += r[p.id] ? r[p.id].rank : 8.5;
          }
          const avgRank = rankSum / this.Engine.POSITIONS.length;
          return {
            team: t,
            owner: this._memberByTeam(t.id),
            ovr,
            off,
            def,
            grade: this.Engine.avgRankToDraftGrade(avgRank),
          };
        }).sort((a, b) => b.ovr - a.ovr);

        const rowsHtml = rankings
          .map(
            (row, idx) => `
            <tr class="${row.owner ? 'online-human-row' : ''}">
              <td>#${idx + 1}</td>
              <td>
                <div class="online-stand-team">
                  ${this.League.getTeamLogoSvg(row.team.id, 22)}
                  <span>${escapeHtml(row.team.fullName)}</span>
                  ${row.owner ? `<span class="online-owner-tag">${escapeHtml(row.owner.display_name)}</span>` : ''}
                </div>
              </td>
              <td><strong>${row.ovr}</strong></td>
              <td>${row.off}</td>
              <td>${row.def}</td>
              <td><strong>${row.grade}</strong></td>
            </tr>
          `
          )
          .join('');

        this.rootEl.innerHTML = `
          <div class="season-topbar">
            <div>
              <div class="season-kicker">${escapeHtml(lg.name)} • ${isOff ? `SEASON ${nextSeasonNum} OFFSEASON DRAFT` : `CODE ${escapeHtml(lg.code)}`}</div>
              <h2 class="season-heading">${isOff ? `SEASON ${nextSeasonNum} POWER RANKINGS` : 'DRAFT COMPLETE — POWER RANKINGS'}</h2>
            </div>
            <div class="online-top-actions">
              <button class="hud-btn" data-ol-action="refresh-draft">REFRESH</button>
              <button class="hud-btn menu-back-btn" data-ol-action="back-home">← LEAGUES</button>
            </div>
          </div>
          ${this._bannerHtml()}
          <div class="online-div-block" style="margin-bottom:14px;">
            <table class="online-stand-table">
              <thead>
                <tr><th>RK</th><th>TEAM</th><th>OVR</th><th>OFF</th><th>DEF</th><th>GRADE</th></tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
          <div class="season-slot-actions">
            ${
              isCommish
                ? `<button class="season-btn primary" data-ol-action="launch-season-from-draft" ${this.loading ? 'disabled' : ''}>${isOff ? `LAUNCH SEASON ${nextSeasonNum} (16 WEEKS)` : 'LAUNCH 16-WEEK SEASON'}</button>`
                : `<div class="online-wait-note">Draft finished! Waiting for commissioner to launch Season ${nextSeasonNum} Week 1...</div>`
            }
          </div>
        `;

        this.rootEl.querySelectorAll('[data-ol-action]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const act = btn.dataset.olAction;
            if (act === 'back-home') this.open();
            else if (act === 'refresh-draft') this._openLeague(lg.id);
            else if (act === 'launch-season-from-draft') this._handleStartSeason(true);
          });
        });
        return;
      }

      const slot = draft.pickOrder[draft.currentPickIdx];
      const onClockTeam = this.League.getTeam(slot.teamId);
      const onClockOwner = this._memberByTeam(slot.teamId);
      const isMyTurn = slot.teamId === myMem.team_id;
      const myRoster = draft.rosters[myMem.team_id] || {};
      const myTeam = this.League.getTeam(myMem.team_id);

      const allowedSet = new Set(
        this.Engine.getAllowedPositionsForPick(draft, myMem.team_id).map((p) => p.id)
      );
      const userGaps = this.Engine.POSITIONS.filter((p) => !myRoster[p.id]).length;
      const roundsLeft = totalRounds - slot.round + 1;
      const forcedGapFill = isOff && isMyTurn && userGaps > 0 && userGaps >= roundsLeft;

      let revealHtml = '';
      if (this.lastDraftReveal) {
        const rev = this.lastDraftReveal;
        const revTeam = this.League.getTeam(rev.teamId);
        const archLabel =
          rev.archetype && this.Engine.QB_ARCHETYPES[rev.archetype]
            ? ` • ${this.Engine.QB_ARCHETYPES[rev.archetype].label.toUpperCase()}`
            : '';
        let outcomeBadge = '';
        if (isOff) {
          if (rev.outcome === 'upgraded') {
            outcomeBadge = `<span class="season-pill green">UPGRADED #${rev.prevRank} → #${rev.rank}!</span>`;
          } else if (rev.outcome === 'kept_incumbent') {
            outcomeBadge = `<span class="season-pill">KEPT INCUMBENT #${rev.prevRank}</span>`;
          } else {
            outcomeBadge = `<span class="season-pill green">GAP FILLED!</span>`;
          }
        }
        revealHtml = `
          <div class="online-draft-reveal">
            <strong>PICK #${rev.overall} (${revTeam.abbr}):</strong>
            ${rev.posId} — Rank #${rev.rank} (${rev.grade})${archLabel}
            ${outcomeBadge}
            ${rev.tag ? `<span class="season-pill gold">${escapeHtml(rev.tag)}</span>` : ''}
          </div>
        `;
      }

      const posCardsHtml = this.Engine.POSITIONS.map((p) => {
        const drafted = myRoster[p.id];
        const pool = draft.pools[p.id] || [];
        const bestAvail = pool.length > 0 ? `#${pool[0]} (${this.Engine.rankToGrade(pool[0])})` : '--';
        const canPick = isMyTurn && !this.loading && allowedSet.has(p.id) && pool.length > 0;

        if (!isOff && drafted) {
          const arch =
            drafted.archetype && this.Engine.QB_ARCHETYPES[drafted.archetype]
              ? ` • ${this.Engine.QB_ARCHETYPES[drafted.archetype].label}`
              : '';
          return `
            <div class="online-draft-pos drafted">
              <div class="online-draft-pos-top">
                <span class="online-draft-pos-id">${p.id}</span>
                <span class="season-pill gold">#${drafted.rank} (${drafted.grade})</span>
              </div>
              <div class="online-draft-pos-label">${escapeHtml(p.label)}${escapeHtml(arch)}</div>
              <div class="online-draft-pos-meta">DRAFTED RD ${drafted.draftedRound} (#${drafted.draftedOverall})</div>
            </div>
          `;
        }

        if (isOff && drafted) {
          const arch =
            drafted.archetype && this.Engine.QB_ARCHETYPES[drafted.archetype]
              ? ` • ${this.Engine.QB_ARCHETYPES[drafted.archetype].label}`
              : '';
          const statusPill =
            drafted.offseasonStatus === 'upgraded'
              ? '<span class="season-pill green">UPGRADED</span>'
              : drafted.offseasonStatus === 'filled_gap'
              ? '<span class="season-pill green">ROOKIE</span>'
              : '';
          const metaTxt = canPick
            ? `TRY UPGRADE • BEST LEFT: ${bestAvail}`
            : forcedGapFill
            ? 'MUST FILL VACANT GAP FIRST'
            : `BEST LEFT: ${bestAvail}`;
          return `
            <button
              type="button"
              class="online-draft-pos drafted ${canPick ? 'pickable' : 'locked'}"
              data-draft-pos="${p.id}"
              ${canPick ? '' : 'disabled'}
            >
              <div class="online-draft-pos-top">
                <span class="online-draft-pos-id">${p.id}</span>
                <span class="season-pill gold">#${drafted.rank} (${drafted.grade})</span>
              </div>
              <div class="online-draft-pos-label">${escapeHtml(p.label)}${escapeHtml(arch)} ${statusPill}</div>
              <div class="online-draft-pos-meta">${metaTxt}</div>
            </button>
          `;
        }

        return `
          <button
            type="button"
            class="online-draft-pos ${isOff ? 'vacant-gap' : ''} ${canPick ? 'pickable' : 'locked'}"
            data-draft-pos="${p.id}"
            ${canPick ? '' : 'disabled'}
          >
            <div class="online-draft-pos-top">
              <span class="online-draft-pos-id">${p.id}${isOff ? ' <span class="season-pill red">GAP</span>' : ''}</span>
              <span class="online-draft-pos-side">${p.side}</span>
            </div>
            <div class="online-draft-pos-label">${escapeHtml(p.label)}</div>
            <div class="online-draft-pos-meta">BEST LEFT: ${bestAvail} • ${pool.length} LEFT</div>
          </button>
        `;
      }).join('');

      const recentPicks = (draft.history || []).slice(-12).reverse();
      const feedHtml =
        recentPicks.length === 0
          ? `<div class="season-slot-empty">No picks made yet — Round 1 is underway!</div>`
          : recentPicks
              .map((rec) => {
                const t = this.League.getTeam(rec.teamId);
                const own = this._memberByTeam(rec.teamId);
                const outcomeTag =
                  rec.outcome === 'upgraded'
                    ? '<span class="online-owner-tag">UPGRADE</span>'
                    : rec.outcome === 'kept_incumbent'
                    ? `<span class="online-owner-tag">KEPT #${rec.prevRank}</span>`
                    : rec.tag
                    ? `<span class="online-owner-tag">${escapeHtml(rec.tag)}</span>`
                    : '';
                return `
                  <div class="online-draft-feed-row ${own ? 'human' : ''}">
                    <span class="online-draft-pick-num">#${rec.overall}</span>
                    ${this.League.getTeamLogoSvg(t.id, 20)}
                    <span class="online-draft-feed-team">${t.abbr}${own ? ` (${escapeHtml(own.display_name)})` : ''}</span>
                    <span class="online-draft-feed-pos">${rec.posId} #${rec.rank} (${rec.grade})</span>
                    ${outcomeTag}
                  </div>
                `;
              })
              .join('');

      const forcedBannerHtml = forcedGapFill
        ? `<div class="draft-forced-banner">REQUIRED PICK: You have ${userGaps} vacant position${userGaps === 1 ? '' : 's'} left with ${roundsLeft} round${roundsLeft === 1 ? '' : 's'} remaining — you must fill a GAP!</div>`
        : '';

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">${escapeHtml(lg.name)} • ${isOff ? `SEASON ${nextSeasonNum} OFFSEASON DRAFT (NO SNAKE)` : 'ASYNC SNAKE DRAFT'} • ROUND ${slot.round} OF ${totalRounds}</div>
            <h2 class="season-heading">PICK #${slot.overall} OF ${totalPicks}</h2>
          </div>
          <div class="online-top-actions">
            <button class="hud-btn" data-ol-action="refresh-draft">REFRESH</button>
            <button class="hud-btn menu-back-btn" data-ol-action="back-home">← LEAGUES</button>
          </div>
        </div>
        ${this._bannerHtml()}
        ${forcedBannerHtml}
        <div class="online-clock-banner ${isMyTurn ? 'my-turn' : ''}">
          <div class="online-member-left">
            ${this.League.getTeamLogoSvg(onClockTeam.id, 40)}
            <div>
              <div class="online-clock-kicker">${isMyTurn ? 'YOUR TURN ON THE CLOCK!' : 'WAITING FOR PICK (AUTO-REFRESHING)'}</div>
              <div class="online-clock-who">${escapeHtml(onClockOwner ? onClockOwner.display_name : 'CPU')} • ${escapeHtml(onClockTeam.fullName)}</div>
            </div>
          </div>
          ${
            !isMyTurn && isCommish
              ? `<button class="season-btn" data-ol-action="force-autopick" ${this.loading ? 'disabled' : ''}>FORCE AUTO-PICK</button>`
              : ''
          }
        </div>
        ${revealHtml}
        <div class="online-subhead">YOUR ROSTER (${escapeHtml(myTeam.fullName)}${isOff ? ` • ${userGaps} GAP${userGaps === 1 ? '' : 'S'} LEFT` : ''}) — ${isMyTurn ? 'CLICK A POSITION TO DRAFT' : 'WAIT FOR YOUR TURN'}</div>
        <div class="online-draft-grid">${posCardsHtml}</div>
        <div class="online-subhead">RECENT DRAFT PICKS</div>
        <div class="online-draft-feed">${feedHtml}</div>
      `;

      this.rootEl.querySelectorAll('[data-draft-pos]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this._handleOnlineDraftPick(btn.dataset.draftPos, false);
        });
      });

      this.rootEl.querySelectorAll('[data-ol-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.olAction;
          if (act === 'back-home') this.open();
          else if (act === 'refresh-draft') this._openLeague(lg.id);
          else if (act === 'force-autopick') this._handleOnlineDraftPick(null, true);
        });
      });
    }

    _computeSeasonStatsFromGames() {
      const stats = {};
      for (const t of this.League.TEAMS) {
        stats[t.id] = this.Engine.createEmptyTeamStats();
      }
      for (const g of this.games || []) {
        if (g.status !== 'final' || !g.box_score || (g.week || 1) > 16) continue;
        if (g.box_score.home && Object.keys(g.box_score.home).length > 0) {
          this.Engine.mergeBoxScoreIntoSeasonStats(stats, g.home_team_id, g.box_score.home);
        }
        if (g.box_score.away && Object.keys(g.box_score.away).length > 0) {
          this.Engine.mergeBoxScoreIntoSeasonStats(stats, g.away_team_id, g.box_score.away);
        }
      }
      return stats;
    }

    _renderHub() {
      const lg = this.activeLeague;
      const myMem = this._getMyMember();
      if (!lg || !myMem) return;
      const isCommish = lg.commissioner_id === this.userId;
      const myTeam = this.League.getTeam(myMem.team_id);
      const schedule = buildScheduleFromGames(this.games);
      const standings = this.Engine.computeStandings(schedule);
      const myRec = formatRecord(standings[myTeam.id]);
      const settings = lg.settings || {};
      const stageBadge =
        lg.status === 'complete'
          ? `SEASON ${lg.season_number || 1} COMPLETE`
          : lg.status === 'playoffs'
          ? `PLAYOFFS • ${this._playoffRoundName(Math.max(1, (lg.current_week || 17) - 16))}`
          : `SEASON ${lg.season_number || 1} • WEEK ${lg.current_week} OF 16`;

      const tabsHtml = [
        { id: 'matchup', label: lg.status === 'complete' ? 'OFFSEASON' : 'NEXT GAME' },
        { id: 'schedule', label: 'SCHEDULE' },
        { id: 'standings', label: 'STANDINGS' },
        { id: 'playoffs', label: 'PLAYOFFS' },
        { id: 'stats', label: 'STATS' },
        { id: 'handicaps', label: 'HANDICAPS' },
      ]
        .map(
          (t) =>
            `<button type="button" class="season-hub-tab ${this.hubTab === t.id ? 'active' : ''}" data-ol-tab="${t.id}">${t.label}</button>`
        )
        .join('');

      let tabBody = '';
      if (this.hubTab === 'matchup') {
        tabBody = this._renderHubMatchup(lg, myMem, isCommish, standings);
      } else if (this.hubTab === 'standings') {
        tabBody = this._renderHubStandings(lg, standings);
      } else if (this.hubTab === 'playoffs') {
        tabBody = this._renderHubPlayoffs(lg, myMem);
      } else if (this.hubTab === 'stats') {
        tabBody = this._renderHubStats(lg, myMem);
      } else if (this.hubTab === 'handicaps') {
        tabBody = this._renderHubHandicaps(lg, myMem, isCommish);
      } else {
        tabBody = this._renderHubSchedule(lg);
      }

      this.rootEl.innerHTML = `
        <div class="season-hub-header" style="--team-primary:${myTeam.primary}">
          <div class="season-hub-id">
            ${this.League.getTeamLogoSvg(myTeam.id, 46)}
            <div>
              <div class="season-kicker">${escapeHtml(lg.name)} • ${stageBadge} • ${settings.quarterLengthMin || 10}M QTR • ${(settings.difficulty || 'easy').toUpperCase()}</div>
              <h2 class="season-heading">${escapeHtml(myTeam.fullName)} <span class="season-rec-pill">${myRec}</span></h2>
            </div>
          </div>
          <div class="online-top-actions">
            <button class="hud-btn" data-ol-action="refresh-hub">REFRESH</button>
            <button class="hud-btn menu-back-btn" data-ol-action="back-home">← LEAGUES</button>
          </div>
        </div>
        ${this._bannerHtml()}
        <div class="season-hub-tabs">${tabsHtml}</div>
        <div class="season-hub-body">${tabBody}</div>
      `;

      this.rootEl.querySelectorAll('[data-ol-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.hubTab = btn.dataset.olTab;
          this.selectedBoxScoreGameId = null;
          this.render();
        });
      });

      this.rootEl.querySelectorAll('[data-ol-week]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.scheduleWeek = Number(btn.dataset.olWeek) || 1;
          this.selectedBoxScoreGameId = null;
          this.render();
        });
      });

      this.rootEl.querySelectorAll('[data-ol-stats-sub]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.statsSubTab = btn.dataset.olStatsSub;
          this.render();
        });
      });

      this.rootEl.querySelectorAll('[data-ol-stat-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.leagueStatCat = btn.dataset.olStatCat;
          this.render();
        });
      });

      this.rootEl.querySelectorAll('[data-ol-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.olAction;
          if (act === 'back-home') {
            this.open();
          } else if (act === 'refresh-hub') {
            this._openLeague(lg.id);
          } else if (act === 'play-week-game') {
            this._launchMyWeekGame();
          } else if (act === 'look-in-game') {
            this._openLookIn(btn.dataset.gameId);
          } else if (act === 'advance-week') {
            this._handleAdvanceWeek();
          } else if (act === 'start-offseason-draft') {
            this._handleStartOffseasonDraft();
          } else if (act === 'hcp-inc') {
            this._adjustTeamHandicap(btn.dataset.teamId, 1);
          } else if (act === 'hcp-dec') {
            this._adjustTeamHandicap(btn.dataset.teamId, -1);
          } else if (act === 'hcp-reset-all') {
            this._resetAllHandicaps();
          } else if (act === 'view-boxscore') {
            this.selectedBoxScoreGameId = btn.dataset.gameId || null;
            this.render();
          } else if (act === 'close-boxscore') {
            this.selectedBoxScoreGameId = null;
            this.render();
          }
        });
      });
    }

    _playoffRoundName(rNum) {
      if (rNum === 1) return 'WILD CARD';
      if (rNum === 2) return 'DIVISIONAL';
      if (rNum === 3) return 'CONF CHAMPS';
      if (rNum === 4) return 'SUPERB OWL';
      return 'PLAYOFFS';
    }

    _renderHubPlayoffs(lg, myMem) {
      const po = lg.league_state && lg.league_state.playoffs;

      // Active or completed 12-team playoff bracket
      if (po && po.rounds) {
        const renderRound = (rNum, title) => {
          const games = po.rounds[rNum] || [];
          if (games.length === 0) {
            return `<div class="po-round-col"><div class="menu-label">${title}</div><div class="po-tbd">TBD</div></div>`;
          }
          const roundDbGames = this.games.filter((g) => g.week === 16 + rNum);
          const cards = games
            .map((g) => {
              const h = this.League.getTeam(g.home);
              const a = this.League.getTeam(g.away);
              const dbG = roundDbGames.find(
                (x) => x.home_team_id === g.home && x.away_team_id === g.away
              );
              const played = g.played || (dbG && dbG.status === 'final');
              const aScore = dbG && dbG.away_score != null ? dbG.away_score : g.awayScore;
              const hScore = dbG && dbG.home_score != null ? dbG.home_score : g.homeScore;
              const winner =
                g.winner || (played && aScore != null && hScore != null ? (hScore >= aScore ? h.id : a.id) : null);
              const isMe = myMem && (g.home === myMem.team_id || g.away === myMem.team_id);
              return `
                <div class="po-game-card ${isMe ? 'me' : ''} ${g.isSuperbOwl ? 'owl' : ''}">
                  <div class="po-team-row ${winner === a.id ? 'win' : ''}">
                    <span>#${g.awaySeed}</span>${this.League.getTeamLogoSvg(a.id, 20)}<span>${a.abbr}</span><strong>${played ? aScore : '-'}</strong>
                  </div>
                  <div class="po-team-row ${winner === h.id ? 'win' : ''}">
                    <span>#${g.homeSeed}</span>${this.League.getTeamLogoSvg(h.id, 20)}<span>${h.abbr}</span><strong>${played ? hScore : '-'}</strong>
                  </div>
                </div>`;
            })
            .join('');
          return `<div class="po-round-col"><div class="menu-label">${title}</div>${cards}</div>`;
        };

        const champBanner = po.champion
          ? (() => {
              const cTeam = this.League.getTeam(po.champion);
              const cOwner = this._memberByTeam(cTeam.id);
              return `
                <div class="online-final-banner" style="margin-bottom:12px;">
                  🏆 SUPERB OWL CHAMPION: ${escapeHtml(cTeam.fullName)}${cOwner ? ` (${escapeHtml(cOwner.display_name)})` : ''}
                </div>`;
            })()
          : '';

        return `
          ${champBanner}
          <div class="po-bracket-grid">
            ${renderRound(1, 'WILD CARD')}
            ${renderRound(2, 'DIVISIONAL (RE-SEEDED)')}
            ${renderRound(3, 'CONF CHAMPS')}
            ${renderRound(4, 'SUPERB OWL • SANTA FE')}
          </div>`;
      }

      // Regular season: unlock live projected playoff picture starting Week 4 (matching Solo Season Mode)
      if ((lg.current_week || 1) <= 3) {
        return `
          <div class="season-bye-card">
            ${this.League.getSuperbOwlSvg(58)}
            <h3>ROAD TO THE SUPERB OWL — SANTA FE</h3>
            <p>The top 6 teams from each conference qualify after Week 16. Division winners (#1 &amp; #2) earn a First-Round Bye. Live playoff rankings &amp; projected matchups unlock starting in <strong>Week 4</strong>!</p>
          </div>`;
      }

      const regSchedule = buildScheduleFromGames(this.games);
      const standings = this.Engine.computeStandings(regSchedule);

      const confCards = this.League.CONFERENCES.map((conf) => {
        const seeds = this.Engine.getConferenceSeeds(regSchedule, conf.id);
        const topIds = new Set(seeds.map((s) => s.teamId));
        const inTheHunt = this.League.TEAMS.filter(
          (t) => t.conference === conf.id && !topIds.has(t.id)
        ).sort((a, b) => this.Engine.compareStandingsRows(standings[a.id], standings[b.id]));

        const seedRows = seeds
          .map((s) => {
            const t = this.League.getTeam(s.teamId);
            const owner = this._memberByTeam(t.id);
            const r = standings[t.id];
            const isMe = myMem && t.id === myMem.team_id;
            return `
              <div class="online-po-seed-row ${isMe ? 'is-me' : ''}">
                <span class="seed-badge ${s.seed <= 2 ? 'bye' : ''}">#${s.seed}${s.seed <= 2 ? ' BYE' : ''}</span>
                ${this.League.getTeamLogoSvg(t.id, 22)}
                <span class="online-po-seed-name">${escapeHtml(t.fullName)}${owner ? ` <span class="online-owner-tag">${escapeHtml(owner.display_name)}</span>` : ''}</span>
                <strong class="online-po-seed-rec">${formatRecord(r)}</strong>
              </div>`;
          })
          .join('');

        const huntRows = inTheHunt
          .map((t, idx) => {
            const owner = this._memberByTeam(t.id);
            const r = standings[t.id];
            const isMe = myMem && t.id === myMem.team_id;
            return `
              <div class="online-po-seed-row hunt ${isMe ? 'is-me' : ''}">
                <span class="online-po-hunt-num">#${7 + idx}</span>
                ${this.League.getTeamLogoSvg(t.id, 20)}
                <span class="online-po-seed-name">${escapeHtml(t.fullName)}${owner ? ` <span class="online-owner-tag">${escapeHtml(owner.display_name)}</span>` : ''}</span>
                <strong class="online-po-seed-rec">${formatRecord(r)}</strong>
              </div>`;
          })
          .join('');

        const wcMatchups =
          seeds.length >= 6
            ? `
              <div class="online-po-wc-preview">
                <div class="menu-label">PROJECTED WILD CARD</div>
                <div class="online-po-wc-line">#6 ${this.League.getTeam(seeds[5].teamId).abbr} at #3 ${this.League.getTeam(seeds[2].teamId).abbr}</div>
                <div class="online-po-wc-line">#5 ${this.League.getTeam(seeds[4].teamId).abbr} at #4 ${this.League.getTeam(seeds[3].teamId).abbr}</div>
              </div>`
            : '';

        return `
          <div class="online-po-conf-card">
            <div class="online-div-title">${escapeHtml(conf.name)} • PLAYOFF PICTURE</div>
            <div class="online-po-seed-list">${seedRows}</div>
            ${wcMatchups}
            <div class="menu-label" style="margin-top:8px;">IN THE HUNT</div>
            <div class="online-po-seed-list">${huntRows}</div>
          </div>`;
      }).join('');

      return `
        <div class="online-po-picture-header">
          <div class="menu-label">LIVE PLAYOFF PICTURE • WEEK ${lg.current_week} OF 16</div>
          <div class="handicap-desc">Top 6 per conference advance after Week 16 (#1 &amp; #2 earn First-Round Byes).</div>
        </div>
        <div class="online-po-picture-grid">${confCards}</div>
      `;
    }

    _getHandicaps(lg) {
      return (lg && lg.league_state && lg.league_state.handicaps) || {};
    }

    _getEffectiveRosters(lg) {
      const base = (lg && lg.league_state && lg.league_state.rosters) || {};
      const hcps = this._getHandicaps(lg);
      if (this.Engine && typeof this.Engine.applyLeagueHandicaps === 'function') {
        return this.Engine.applyLeagueHandicaps(base, hcps);
      }
      return base;
    }

    _formatHandicapPill(hcp) {
      const val = Math.round(Number(hcp) || 0);
      if (val === 0) return '';
      const cls = val > 0 ? 'pos' : 'neg';
      return `<span class="handicap-pill ${cls}">HCP ${val > 0 ? `+${val}` : val}</span>`;
    }

    async _adjustTeamHandicap(teamId, delta) {
      const lg = this.activeLeague;
      if (!lg || lg.commissioner_id !== this.userId || !teamId) return;

      const curState = lg.league_state && typeof lg.league_state === 'object' ? lg.league_state : {};
      const curHcps = { ...(curState.handicaps || {}) };
      const prev = Math.round(Number(curHcps[teamId]) || 0);
      const next = Math.max(-5, Math.min(5, prev + delta));
      if (next === prev) return;
      if (next === 0) {
        delete curHcps[teamId];
      } else {
        curHcps[teamId] = next;
      }

      const nextLeagueState = { ...curState, handicaps: curHcps };
      lg.league_state = nextLeagueState;
      this.errorMsg = null;
      this.statusMsg = null;
      this.render();

      try {
        const client = this.Supa.getClient();
        const { error } = await client
          .from('leagues')
          .update({ league_state: nextLeagueState })
          .eq('id', lg.id);
        if (error) throw error;
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.render();
      }
    }

    async _resetAllHandicaps() {
      const lg = this.activeLeague;
      if (!lg || lg.commissioner_id !== this.userId) return;

      const curState = lg.league_state && typeof lg.league_state === 'object' ? lg.league_state : {};
      const nextLeagueState = { ...curState, handicaps: {} };
      lg.league_state = nextLeagueState;
      this.errorMsg = null;
      this.statusMsg = 'All team handicaps reset to 0.';
      this.render();

      try {
        const client = this.Supa.getClient();
        const { error } = await client
          .from('leagues')
          .update({ league_state: nextLeagueState })
          .eq('id', lg.id);
        if (error) throw error;
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.render();
      }
    }

    _renderHubHandicaps(lg, myMem, isCommish) {
      const baseRosters = (lg.league_state && lg.league_state.rosters) || {};
      const hcps = this._getHandicaps(lg);
      const effRosters = this._getEffectiveRosters(lg);
      const anyActive = Object.values(hcps).some((v) => Math.round(Number(v) || 0) !== 0);

      // Sort human-controlled teams first, then alphabetical by city/name
      const teams = this.League.TEAMS.slice().sort((a, b) => {
        const aOwn = this._memberByTeam(a.id) ? 1 : 0;
        const bOwn = this._memberByTeam(b.id) ? 1 : 0;
        if (bOwn !== aOwn) return bOwn - aOwn;
        return a.fullName.localeCompare(b.fullName);
      });

      const rowsHtml = teams
        .map((t) => {
          const owner = this._memberByTeam(t.id);
          const isMe = myMem && t.id === myMem.team_id;
          const hcp = Math.round(Number(hcps[t.id]) || 0);
          const baseOvr = baseRosters[t.id] ? this.Engine.computeTeamOverall(baseRosters[t.id]) : 75;
          const effOvr = effRosters[t.id] ? this.Engine.computeTeamOverall(effRosters[t.id]) : baseOvr;
          const hcpLabel = hcp > 0 ? `+${hcp}` : String(hcp);
          const hcpCls = hcp > 0 ? 'pos' : hcp < 0 ? 'neg' : 'zero';
          const ovrText = hcp !== 0 ? `${baseOvr} → <strong>${effOvr}</strong>` : `<strong>${baseOvr}</strong>`;

          const ctrlHtml = isCommish
            ? `
              <div class="handicap-ctrl-group">
                <button type="button" class="hud-btn handicap-ctrl-btn" data-ol-action="hcp-dec" data-team-id="${t.id}" ${hcp <= -5 ? 'disabled' : ''}>−</button>
                <span class="handicap-pill ${hcpCls}">${hcpLabel}</span>
                <button type="button" class="hud-btn handicap-ctrl-btn" data-ol-action="hcp-inc" data-team-id="${t.id}" ${hcp >= 5 ? 'disabled' : ''}>+</button>
              </div>
            `
            : `<span class="handicap-pill ${hcpCls}">${hcpLabel}</span>`;

          return `
            <div class="handicap-row ${isMe ? 'is-me' : ''}">
              <div class="handicap-team">
                ${this.League.getTeamLogoSvg(t.id, 28)}
                <div>
                  <div class="handicap-team-name">${escapeHtml(t.fullName)}</div>
                  <div class="handicap-team-sub">${owner ? escapeHtml(owner.display_name) : 'CPU'} • OVR ${ovrText}</div>
                </div>
              </div>
              <div class="handicap-right">${ctrlHtml}</div>
            </div>
          `;
        })
        .join('');

      return `
        <div class="handicap-panel">
          <div class="handicap-header">
            <div>
              <div class="menu-label">LEAGUE HANDICAPS (-5 TO +5)</div>
              <div class="handicap-desc">
                Each <strong>+1</strong> boosts every position on a team by +1 rank (~+2.5 OVR); <strong>−1</strong> lowers every position by 1 rank.
                ${isCommish ? 'Changes apply immediately to upcoming games.' : 'Visible to all players • Only the Commissioner can adjust.'}
              </div>
            </div>
            ${
              isCommish && anyActive
                ? `<button type="button" class="hud-btn" data-ol-action="hcp-reset-all">RESET ALL</button>`
                : ''
            }
          </div>
          <div class="handicap-list">${rowsHtml}</div>
        </div>
      `;
    }

    _renderOffseasonCard(lg, myMem, isCommish) {
      const curState = lg.league_state && typeof lg.league_state === 'object' ? lg.league_state : {};
      const po = curState.playoffs || null;
      const off = curState.offseason || null;
      const trophyCase = Array.isArray(curState.trophyCase) ? curState.trophyCase : [];
      const seasonNum = lg.season_number || 1;
      const nextSeasonNum = (off && off.nextSeasonNumber) || seasonNum + 1;

      const champId = po && po.champion ? po.champion : null;
      const champTeam = champId ? this.League.getTeam(champId) : null;
      const champOwner = champId ? this._memberByTeam(champId) : null;
      const owlGame = po && po.rounds && po.rounds[4] && po.rounds[4][0];
      const scoreLine = owlGame
        ? `${this.League.getTeam(owlGame.away).abbr} ${owlGame.awayScore} – ${owlGame.homeScore} ${this.League.getTeam(owlGame.home).abbr}`
        : '';

      const champHeroHtml = champTeam
        ? `
          <div class="season-end-hero" style="margin-bottom:14px;">
            ${this.League.getSuperbOwlSvg(68)}
            <div class="season-kicker">SEASON ${seasonNum} • SUPERB OWL • SANTA FE, NM</div>
            <h2 class="season-heading">${champId === myMem.team_id ? '🏆 YOU WON THE SUPERB OWL!' : `🏆 ${escapeHtml(champTeam.fullName)} WIN THE SUPERB OWL!`}</h2>
            <div class="season-end-champ">
              ${this.League.getTeamLogoSvg(champTeam.id, 44)}
              <span>${escapeHtml(scoreLine)}${champOwner ? ` • ${escapeHtml(champOwner.display_name)}` : ''}</span>
            </div>
          </div>`
        : '';

      let retirementsHtml = '';
      if (off && off.retirements && off.draftOrder) {
        const myRet = (off.retirements.retired && off.retirements.retired[myMem.team_id]) || [];
        const needCounts = off.retirements.leagueNeedCounts || {};
        const pickSlotNum = off.draftOrder.indexOf(myMem.team_id) + 1;

        const myRetCards = myRet
          .map((item) => {
            const posMeta = this.Engine.POSITIONS.find((p) => p.id === item.posId) || {
              label: item.posId,
              short: item.posId,
            };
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
                      ? `<span class="draft-grade-mini ${gradeClass(prev.grade)}">${prev.grade} (#${prev.rank})</span>${escapeHtml(archText)}`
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

        const orderChips = off.draftOrder
          .map((tid, idx) => {
            const t = this.League.getTeam(tid);
            const own = this._memberByTeam(tid);
            const isMe = tid === myMem.team_id;
            return `<span class="season-pill ${isMe ? 'green' : own ? 'gold' : ''}">#${idx + 1} ${t.abbr}${own ? ` (${escapeHtml(own.display_name)})` : ''}</span>`;
          })
          .join('');

        retirementsHtml = `
          <div class="online-div-block" style="padding:14px;margin-bottom:14px;">
            <div class="menu-label">SEASON ${nextSeasonNum} OFFSEASON • YOUR DRAFT SLOT: #${pickSlotNum} OF 16 (4 ROUNDS • NO SNAKE)</div>
            <p class="season-intro" style="margin:6px 0 12px;">Two position groups randomly retired on every team. Fill both vacant gaps in the 4-round Offseason Draft, then use your remaining picks to try to upgrade other groups! (≤ 6 S-tier stars league-wide)</p>
            <div class="menu-label">YOUR RETIRING POSITION GROUPS</div>
            <div class="retire-cards-list">${myRetCards}</div>
            <div class="menu-label" style="margin-top:12px;">LEAGUE-WIDE RETIREMENT DEMAND</div>
            <div class="retire-demand-grid">${demandChips}</div>
            <div class="menu-label" style="margin-top:12px;">SEASON ${nextSeasonNum} DRAFT ORDER (REVERSE STANDINGS)</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">${orderChips}</div>
          </div>`;
      }

      const trophyHtml =
        trophyCase.length > 0
          ? `
            <div class="online-div-block" style="padding:12px;margin-bottom:14px;">
              <div class="menu-label">LEAGUE TROPHY CASE</div>
              <div class="online-draft-feed" style="margin-top:6px;">
                ${trophyCase
                  .slice()
                  .reverse()
                  .map((tr) => {
                    const ct = this.League.getTeam(tr.championTeamId);
                    return `
                      <div class="online-draft-feed-row">
                        <span class="online-draft-pick-num">S${tr.seasonNumber}</span>
                        ${this.League.getTeamLogoSvg(ct.id, 20)}
                        <span class="online-draft-feed-team">🏆 ${escapeHtml(ct.fullName)} (${escapeHtml(tr.championOwner || 'CPU')})</span>
                        <span class="online-draft-feed-pos">${escapeHtml(tr.owlScore || '')}</span>
                      </div>`;
                  })
                  .join('')}
              </div>
            </div>`
          : '';

      const actionBar = isCommish
        ? `
          <div class="online-commish-bar">
            <span class="online-commish-note">Commissioner: Review retirements &amp; start the Season ${nextSeasonNum} 4-Round Async Offseason Draft when ready.</span>
            <button class="season-btn primary" data-ol-action="start-offseason-draft" ${this.loading ? 'disabled' : ''}>START SEASON ${nextSeasonNum} OFFSEASON DRAFT →</button>
          </div>`
        : `<div class="online-wait-note">Season ${seasonNum} complete! Waiting for the Commissioner to launch the Season ${nextSeasonNum} 4-Round Offseason Draft...</div>`;

      return `${champHeroHtml}${retirementsHtml}${trophyHtml}${actionBar}`;
    }

    _renderHubMatchup(lg, myMem, isCommish, standings) {
      if (lg.status === 'complete') {
        return this._renderOffseasonCard(lg, myMem, isCommish);
      }

      const wkGames = this.games.filter((g) => g.week === lg.current_week);
      const myGame = wkGames.find(
        (g) => g.home_team_id === myMem.team_id || g.away_team_id === myMem.team_id
      );

      let matchupCard = `<div class="season-slot-empty">Season complete! Check final Standings, Playoffs, Schedule, and Stats.</div>`;
      if (!myGame && lg.status === 'playoffs') {
        const po = lg.league_state && lg.league_state.playoffs;
        const rNum = Math.max(1, (lg.current_week || 17) - 16);
        const hasBye =
          rNum === 1 &&
          po &&
          po.seeds &&
          ['great_lakes', 'heartland'].some((c) =>
            (po.seeds[c] || []).slice(0, 2).some((s) => s.teamId === myMem.team_id)
          );
        matchupCard = `
          <div class="season-bye-card">
            ${this.League.getSuperbOwlSvg(54)}
            <h3>${hasBye ? 'FIRST-ROUND BYE!' : `${this._playoffRoundName(rNum)} ROUND`}</h3>
            <p>${
              hasBye
                ? 'You clinched a Top-2 seed and earned a Wild Card bye! Check the PLAYOFFS tab to track your upcoming Divisional opponent.'
                : 'Your team is out of this playoff round. Check the PLAYOFFS tab to follow the bracket!'
            }</p>
          </div>`;
      }
      if (myGame && lg.status !== 'complete') {
        const homeTeam = this.League.getTeam(myGame.home_team_id);
        const awayTeam = this.League.getTeam(myGame.away_team_id);
        const homeOwner = this._memberByTeam(myGame.home_team_id);
        const awayOwner = this._memberByTeam(myGame.away_team_id);
        const isUserHome = myGame.home_team_id === myMem.team_id;
        const alreadySubmitted = isUserHome
          ? Boolean(myGame.home_submitted_by)
          : Boolean(myGame.away_submitted_by);
        const hcps = this._getHandicaps(lg);
        const rosters = this._getEffectiveRosters(lg);
        const awayRoster = rosters[awayTeam.id] || null;
        const homeRoster = rosters[homeTeam.id] || null;
        const homeOvr = homeRoster ? this.Engine.computeTeamOverall(homeRoster) : 75;
        const awayOvr = awayRoster ? this.Engine.computeTeamOverall(awayRoster) : 75;
        const awayHcpPill = this._formatHandicapPill(hcps[awayTeam.id]);
        const homeHcpPill = this._formatHandicapPill(hcps[homeTeam.id]);
        const weather = myGame.weather || { mode: 'off', mph: 0 };
        const weatherLabel =
          weather.label ||
          (weather.mode === 'off'
            ? 'CALM / DOME'
            : `${weather.mode.toUpperCase()} (${weather.mph || 0} MPH)`);
        const isPlayoffGame = lg.status === 'playoffs' || (myGame.week || 1) > 16;
        const playoffRoundNum = isPlayoffGame ? Math.max(1, (myGame.week || lg.current_week || 17) - 16) : 0;
        const isSuperbOwl = isPlayoffGame && playoffRoundNum === 4;
        const roundLabel = isPlayoffGame ? this._playoffRoundName(playoffRoundNum) : `WEEK ${lg.current_week}`;
        const siteLabel = isSuperbOwl
          ? `${this.League.SUPERB_OWL_SITE.stadium} • ${this.League.SUPERB_OWL_SITE.city}`
          : `${homeTeam.stadium}${homeTeam.dome ? ' (DOME)' : ''}`;
        const typeTag = isSuperbOwl
          ? `SUPERB OWL${myGame.is_h2h ? ' • H2H' : ''}`
          : isPlayoffGame
          ? `${roundLabel} PLAYOFF${myGame.is_h2h ? ' • H2H' : ''}`
          : myGame.is_h2h
          ? 'HEAD-TO-HEAD VS FRIEND'
          : homeTeam.division === awayTeam.division
          ? 'DIVISION RIVALRY'
          : homeTeam.conference === awayTeam.conference
          ? 'CONFERENCE GAME'
          : 'INTERCONFERENCE';

        let actionBlock = '';
        if (myGame.status === 'final') {
          actionBlock = `<div class="online-final-banner">FINAL: ${awayTeam.abbr} ${myGame.away_score} – ${myGame.home_score} ${homeTeam.abbr}</div>`;
        } else if (myGame.is_h2h && alreadySubmitted) {
          const oppName = isUserHome
            ? (awayOwner ? awayOwner.display_name : 'Opponent')
            : (homeOwner ? homeOwner.display_name : 'Opponent');
          actionBlock = `<div class="online-wait-note">Your score is locked in! Waiting for ${escapeHtml(oppName)} to play...</div>`;
        } else {
          const savedSnap = this._getSavedGameSnapshot(myGame);
          let btnLabel = myGame.is_h2h ? 'OPEN H2H MATCH ROOM' : `PLAY ${roundLabel} GAME`;
          if (!myGame.is_h2h && savedSnap) {
            const qLabel = savedSnap.quarter <= 4 ? `Q${savedSnap.quarter}` : 'OT';
            const mySc = savedSnap.playerScore ?? 0;
            const oppSc = savedSnap.cpuScore ?? 0;
            btnLabel = `RESUME ${roundLabel} GAME (${qLabel} • ${mySc}–${oppSc})`;
          }
          actionBlock = `<button class="season-btn primary big" data-ol-action="play-week-game" ${this.loading ? 'disabled' : ''}>${btnLabel}</button>`;
        }

        // Position-by-position comparison bars (matching offline Season Mode!)
        let compHtml = '';
        if (awayRoster && homeRoster) {
          const leftFillCls = isUserHome ? 'opp' : 'my';
          const rightFillCls = isUserHome ? 'my' : 'opp';
          const compRows = this.Engine.POSITIONS.map((p) => {
            const leftR = awayRoster[p.id];
            const rightR = homeRoster[p.id];
            if (!leftR || !rightR) return '';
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
          compHtml = `
            <div class="h2h-comp-section">
              <div class="menu-label">MATCHUP BREAKDOWN (${escapeHtml(awayTeam.abbr)}${!isUserHome ? ' • YOU' : ''} vs ${escapeHtml(homeTeam.abbr)}${isUserHome ? ' • YOU' : ''})</div>
              <div class="h2h-bars">${compRows}</div>
            </div>
          `;
        }

        matchupCard = `
          <div class="h2h-card">
            <div class="h2h-meta-bar">
              <span class="season-pill gold">${typeTag}</span>
              <span class="season-pill">${escapeHtml(siteLabel)}</span>
              <span class="season-pill">${escapeHtml(weatherLabel)}</span>
            </div>

            <div class="h2h-banner">
              <div class="h2h-side ${awayTeam.id === myMem.team_id ? 'is-user' : ''}">
                ${this.League.getTeamLogoSvg(awayTeam.id, 62)}
                <div class="h2h-team-name">${escapeHtml(awayTeam.fullName)}</div>
                <div class="h2h-team-sub">AWAY • ${formatRecord(standings[awayTeam.id])} • OVR ${awayOvr} ${awayHcpPill} • ${awayOwner ? escapeHtml(awayOwner.display_name) : 'CPU'}</div>
              </div>
              <div class="h2h-vs">AT</div>
              <div class="h2h-side ${homeTeam.id === myMem.team_id ? 'is-user' : ''}">
                ${this.League.getTeamLogoSvg(homeTeam.id, 62)}
                <div class="h2h-team-name">${escapeHtml(homeTeam.fullName)}</div>
                <div class="h2h-team-sub">HOME • ${formatRecord(standings[homeTeam.id])} • OVR ${homeOvr} ${homeHcpPill} • ${homeOwner ? escapeHtml(homeOwner.display_name) : 'CPU'}</div>
              </div>
            </div>

            <div class="h2h-actions">${actionBlock}</div>
            ${compHtml}
          </div>
        `;
      }

      // Weekly human completion tracker
      const poObj = lg.league_state && lg.league_state.playoffs;
      const curPoRound = lg.status === 'playoffs' ? Math.max(1, (lg.current_week || 17) - 16) : 0;
      const humanChecks = this.members
        .map((m) => {
          const team = this.League.getTeam(m.team_id);
          const g = wkGames.find((x) => x.home_team_id === m.team_id || x.away_team_id === m.team_id);
          let badge = '<span class="season-pill">PENDING</span>';
          let vsText = '';
          let lookInBtn = '';
          if (!g && lg.status === 'playoffs') {
            const hasBye =
              curPoRound === 1 &&
              poObj &&
              poObj.seeds &&
              ['great_lakes', 'heartland'].some((c) =>
                (poObj.seeds[c] || []).slice(0, 2).some((s) => s.teamId === m.team_id)
              );
            badge = hasBye
              ? '<span class="season-pill gold">1ST-ROUND BYE</span>'
              : '<span class="season-pill">ELIMINATED</span>';
          }
          if (g) {
            const isHome = g.home_team_id === m.team_id;
            const oppId = isHome ? g.away_team_id : g.home_team_id;
            const oppTeam = this.League.getTeam(oppId);
            const oppLoc = `${isHome ? 'vs' : '@'} ${oppTeam ? oppTeam.abbr : oppId.toUpperCase()}`;
            vsText = ` • ${oppLoc}`;
            const isOtherGame = g.home_team_id !== myMem.team_id && g.away_team_id !== myMem.team_id;
            const submitted = g.status === 'final' || (isHome ? Boolean(g.home_submitted_by) : Boolean(g.away_submitted_by));
            if (g.status === 'final') {
              const myScore = isHome ? g.home_score : g.away_score;
              const oppScore = isHome ? g.away_score : g.home_score;
              if (myScore > oppScore) {
                badge = `<span class="season-pill green">W ${myScore}–${oppScore} ${oppLoc}</span>`;
              } else if (myScore < oppScore) {
                badge = `<span class="season-pill red">L ${myScore}–${oppScore} ${oppLoc}</span>`;
              } else {
                badge = `<span class="season-pill gold">T ${myScore}–${oppScore} ${oppLoc}</span>`;
              }
            } else if (g.status === 'in_progress') {
              const live = g.box_score && g.box_score.live;
              const scTxt =
                g.home_score != null && g.away_score != null
                  ? ` ${isHome ? g.home_score : g.away_score}–${isHome ? g.away_score : g.home_score}`
                  : '';
              const qTxt = live ? ` Q${live.quarter}` : '';
              badge = `<span class="season-pill green">🔴 LIVE${qTxt}${scTxt}</span>`;
              if (isOtherGame) {
                lookInBtn = `<button class="season-btn primary" style="padding:4px 9px;font-size:10px;" data-ol-action="look-in-game" data-game-id="${g.id}">👁 LOOK IN</button>`;
              }
            } else if (submitted) {
              badge = `<span class="season-pill gold">SUBMITTED ${oppLoc}</span>`;
            } else {
              badge = `<span class="season-pill">PENDING ${oppLoc}</span>`;
              if (isOtherGame && g.is_h2h) {
                lookInBtn = `<button class="season-btn primary" style="padding:4px 9px;font-size:10px;" data-ol-action="look-in-game" data-game-id="${g.id}">👁 LOOK IN</button>`;
              }
            }
          }
          return `
            <div class="online-member-row compact">
              <div class="online-member-left">
                ${this.League.getTeamLogoSvg(team.id, 26)}
                <span class="online-member-name">${escapeHtml(m.display_name)} (${team.abbr})${vsText}</span>
              </div>
              <div class="online-top-actions" style="align-items:center;">
                ${badge}
                ${lookInBtn}
              </div>
            </div>
          `;
        })
        .join('');

      const advanceBtnLabel =
        lg.status === 'playoffs'
          ? lg.current_week >= 20
            ? 'FINALIZE SUPERB OWL'
            : 'ADVANCE PLAYOFF ROUND'
          : lg.current_week >= 16
          ? 'START PLAYOFFS (W16 FINAL)'
          : `ADVANCE TO WEEK ${lg.current_week + 1}`;
      const commishBar =
        isCommish && lg.status !== 'complete'
          ? `
            <div class="online-commish-bar">
              <span class="online-commish-note">Commissioner: Advance when friends finish ${lg.status === 'playoffs' ? this._playoffRoundName(Math.max(1, (lg.current_week || 17) - 16)) : `Week ${lg.current_week}`} (sims remaining CPU games).</span>
              <button class="season-btn primary" data-ol-action="advance-week" ${this.loading ? 'disabled' : ''}>${advanceBtnLabel}</button>
            </div>
          `
          : '';

      const progressHeading =
        lg.status === 'playoffs'
          ? `${this._playoffRoundName(Math.max(1, (lg.current_week || 17) - 16))} LEAGUE PROGRESS`
          : `WEEK ${lg.current_week} LEAGUE PROGRESS`;

      return `
        ${matchupCard}
        ${lg.status !== 'complete' ? `<div class="online-subhead">${progressHeading}</div><div class="online-member-list">${humanChecks}</div>` : ''}
        ${commishBar}
      `;
    }

    _renderLookIn() {
      const lg = this.activeLeague;
      const g = this.games.find((x) => x.id === this.lookInGameId);
      if (!lg || !g) {
        this.view = 'hub';
        this.render();
        return;
      }

      const homeT = this.League.getTeam(g.home_team_id);
      const awayT = this.League.getTeam(g.away_team_id);
      const homeOwner = this._memberByTeam(g.home_team_id);
      const awayOwner = this._memberByTeam(g.away_team_id);
      const live = (g.box_score && g.box_score.live) || null;
      const fmtClk = (sec) => {
        const s = Math.max(0, Math.ceil(sec || 0));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${m}:${r < 10 ? '0' : ''}${r}`;
      };
      const ord = (d) => (d === 1 ? '1ST' : d === 2 ? '2ND' : d === 3 ? '3RD' : '4TH');
      const spot = (yd) => {
        const y = Math.round(yd || 25);
        if (y === 50) return '50 YD';
        return y < 50 ? `OWN ${y}` : `OPP ${100 - y}`;
      };

      const hScore = g.home_score ?? (live ? live.homeScore : 0) ?? 0;
      const aScore = g.away_score ?? (live ? live.awayScore : 0) ?? 0;
      const q = live ? live.quarter || 1 : 1;
      const clk = live ? fmtClk(live.clockSec) : '--:--';
      const statusTxt =
        g.status === 'final'
          ? 'FINAL'
          : live
          ? `${ord(live.down || 1)} & ${live.yardsToGo || 10} • ${spot(live.yardLine)}`
          : 'GAME IN PROGRESS';

      const ballPct = live ? Math.max(2, Math.min(98, Math.round(live.yardLine || 25))) : 25;
      const fdPct = live ? Math.min(100, Math.round((live.yardLine || 25) + (live.yardsToGo || 10))) : 35;

      const feedRows =
        live && Array.isArray(live.driveLog) && live.driveLog.length > 0
          ? live.driveLog
              .slice()
              .reverse()
              .map(
                (p) => `
                  <div class="online-draft-feed-row">
                    <span class="online-draft-pick-num">${escapeHtml(p.clock || '')}</span>
                    <span class="online-draft-feed-team">${escapeHtml(p.downDist || '')} — ${escapeHtml(p.label || '')}</span>
                    <span class="online-draft-feed-pos">${p.yards > 0 ? `+${p.yards}` : p.yards} YDS</span>
                  </div>
                `
              )
              .join('')
          : `<div class="season-slot-empty">Waiting for the next play to sync... (auto-refreshing every 5s)</div>`;

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">👁 LEAGUE LOOK-IN • WEEK ${g.week} • ${g.status === 'final' ? 'FINAL' : '🔴 LIVE'}</div>
            <h2 class="season-heading">${awayT.abbr} @ ${homeT.abbr}</h2>
          </div>
          <div class="online-top-actions">
            <button class="hud-btn" data-ol-action="refresh-lookin">REFRESH</button>
            <button class="hud-btn menu-back-btn" data-ol-action="close-lookin">← LEAGUE</button>
          </div>
        </div>
        <div class="online-scorebug">
          <div class="online-scorebug-main">
            <div class="online-sb-side compact ${live && live.offenseTeamId === awayT.id ? 'has-ball' : ''}">
              ${this.League.getTeamLogoSvg(awayT.id, 30)}
              <div class="online-sb-info">
                <div class="online-sb-name">${escapeHtml(awayOwner ? awayOwner.display_name : 'CPU')} (${awayT.abbr})</div>
              </div>
              <div class="online-sb-score">${aScore}</div>
            </div>
            <div class="online-scorebug-clock">
              <div class="online-sb-qtr">${g.status === 'final' ? 'FINAL' : `Q${q} ${clk}`}</div>
              <div class="online-sb-down">${statusTxt}</div>
            </div>
            <div class="online-sb-side compact ${live && live.offenseTeamId === homeT.id ? 'has-ball' : ''}">
              <div class="online-sb-score">${hScore}</div>
              <div class="online-sb-info right">
                <div class="online-sb-name">${escapeHtml(homeOwner ? homeOwner.display_name : 'CPU')} (${homeT.abbr})</div>
              </div>
              ${this.League.getTeamLogoSvg(homeT.id, 30)}
            </div>
          </div>
          ${
            live && g.status !== 'final'
              ? `
                <div class="online-field-strip">
                  <div class="online-fs-ez left">OWN</div>
                  <div class="online-fs-turf">
                    <div class="online-fs-mid">50</div>
                    ${fdPct < 100 ? `<div class="online-fs-fd" style="left:${fdPct}%;"></div>` : ''}
                    <div class="online-fs-ball" style="left:${ballPct}%;">🏈</div>
                  </div>
                  <div class="online-fs-ez right">TD</div>
                </div>
              `
              : ''
          }
        </div>
        <div class="online-subhead">LIVE PLAY-BY-PLAY FEED</div>
        <div class="online-draft-feed" style="max-height:280px;">${feedRows}</div>
      `;

      this.rootEl.querySelectorAll('[data-ol-action]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const act = btn.dataset.olAction;
          if (act === 'close-lookin') {
            this._stopDraftPoll();
            this.lookInGameId = null;
            this.view = 'hub';
            this._openLeague(lg.id);
          } else if (act === 'refresh-lookin') {
            const client = this.Supa.getClient();
            const { data } = await client.from('league_games').select('*').eq('id', g.id).single();
            if (data) {
              const idx = this.games.findIndex((x) => x.id === data.id);
              if (idx >= 0) this.games[idx] = data;
              this.render();
            }
          }
        });
      });
    }

    _renderHubStats(lg, myMem) {
      const seasonStats = this._computeSeasonStatsFromGames();
      const isTeam = this.statsSubTab === 'team';
      let content = '';

      if (isTeam) {
        const s = seasonStats[myMem.team_id] || this.Engine.createEmptyTeamStats();
        const cmpPct = s.qbAtt > 0 ? Math.round((s.qbComp / s.qbAtt) * 100) : 0;
        const rbAvg = s.rbAtt > 0 ? (s.rbYards / s.rbAtt).toFixed(1) : '0.0';
        const puntAvg = s.punts > 0 ? (s.puntYards / s.punts).toFixed(1) : '--';
        content = `
          <div class="my-stats-grid">
            <div class="stat-panel">
              <div class="menu-label">QUARTERBACK</div>
              <div class="stat-line"><span>COMP / ATT</span><strong>${s.qbComp} / ${s.qbAtt} (${cmpPct}%)</strong></div>
              <div class="stat-line"><span>PASS YARDS</span><strong>${s.qbPassYards}</strong></div>
              <div class="stat-line"><span>PASS TDs / INTs</span><strong>${s.qbPassTds} / ${s.qbInts}</strong></div>
              <div class="stat-line"><span>QB RUSH</span><strong>${s.qbRushAtt} ATT • ${s.qbRushYards} YDS • ${s.qbRushTds} TD</strong></div>
            </div>
            <div class="stat-panel">
              <div class="menu-label">RUNNING BACK</div>
              <div class="stat-line"><span>CARRIES / YDS</span><strong>${s.rbAtt} ATT • ${s.rbYards} YDS</strong></div>
              <div class="stat-line"><span>YARDS / CARRY</span><strong>${rbAvg}</strong></div>
              <div class="stat-line"><span>RUSH TDs</span><strong>${s.rbTds}</strong></div>
              <div class="stat-line"><span>FUMBLES</span><strong>${s.rbFumbles}</strong></div>
            </div>
            <div class="stat-panel">
              <div class="menu-label">RECEIVING</div>
              <div class="stat-line"><span>CATCHES / YDS</span><strong>${s.recCatches} REC • ${s.recYards} YDS</strong></div>
              <div class="stat-line"><span>YAC YARDS</span><strong>${s.recYac}</strong></div>
              <div class="stat-line"><span>REC TDs</span><strong>${s.recTds}</strong></div>
            </div>
            <div class="stat-panel">
              <div class="menu-label">DEFENSE &amp; KICKING</div>
              <div class="stat-line"><span>PTS / YDS ALLOWED</span><strong>${s.defPointsAllowed} PTS • ${s.defYardsAllowed} YDS</strong></div>
              <div class="stat-line"><span>TAKEAWAYS / SACKS</span><strong>${s.defTurnovers} TO • ${s.defSacks} SCK</strong></div>
              <div class="stat-line"><span>FG / PAT</span><strong>${s.fgMade}/${s.fgAtt} FG • ${s.patMade}/${s.patAtt} PAT</strong></div>
              <div class="stat-line"><span>PUNTS</span><strong>${s.punts} (${puntAvg} AVG)</strong></div>
            </div>
          </div>
        `;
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
              `<button type="button" class="wk-pill ${this.leagueStatCat === c.id ? 'active' : ''}" data-ol-stat-cat="${c.id}">${c.label}</button>`
          )
          .join('');

        const rows = this.League.TEAMS.map((t) => ({
          team: t,
          owner: this._memberByTeam(t.id),
          s: seasonStats[t.id] || this.Engine.createEmptyTeamStats(),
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
            <tr class="${r.team.id === myMem.team_id ? 'highlight-me' : r.owner ? 'online-human-row' : ''}">
              <td>${idx + 1}</td>
              <td class="team-cell">${this.League.getTeamLogoSvg(r.team.id, 20)} ${r.team.abbr}${r.owner ? ` <span class="online-owner-tag">${escapeHtml(r.owner.display_name)}</span>` : ''}</td>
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
          </div>
        `;
      }

      return `
        <div class="season-subtabs">
          <button type="button" class="season-seg-btn ${isTeam ? 'active' : ''}" data-ol-stats-sub="team">MY TEAM STATS</button>
          <button type="button" class="season-seg-btn ${!isTeam ? 'active' : ''}" data-ol-stats-sub="league">LEAGUE RANKINGS</button>
        </div>
        ${content}
      `;
    }

    _renderHubStandings(lg, precomputedRows = null) {
      const regSchedule = buildScheduleFromGames(this.games);
      const rows = precomputedRows || this.Engine.computeStandings(regSchedule);
      const showSeeds =
        lg &&
        (lg.status === 'playoffs' || lg.status === 'complete' || (lg.current_week || 1) > 3);

      const confHtml = this.League.CONFERENCES.map((conf) => {
        const seedMap = {};
        if (showSeeds) {
          const seeds = this.Engine.getConferenceSeeds(regSchedule, conf.id);
          for (const s of seeds) seedMap[s.teamId] = s.seed;
        }
        const divHtml = conf.divisions
          .map((div) => {
            const teams = this.League.TEAMS.filter(
              (t) => t.conference === conf.id && t.division === div.id
            ).sort((a, b) => this.Engine.compareStandingsRows(rows[a.id], rows[b.id]));

            const trs = teams
              .map((t) => {
                const r = rows[t.id];
                const owner = this._memberByTeam(t.id);
                const diff = (r.pf || 0) - (r.pa || 0);
                const sd = seedMap[t.id];
                const seedBadge = sd
                  ? `<span class="seed-badge ${sd <= 2 ? 'bye' : ''}">#${sd}${sd <= 2 ? ' BYE' : ''}</span>`
                  : '';
                return `
                  <tr class="${owner ? 'online-human-row' : ''}">
                    <td>
                      <div class="online-stand-team">
                        ${this.League.getTeamLogoSvg(t.id, 22)}
                        <span>${escapeHtml(t.city)} ${escapeHtml(t.name)}</span>
                        ${seedBadge}
                        ${owner ? `<span class="online-owner-tag">${escapeHtml(owner.display_name)}</span>` : ''}
                      </div>
                    </td>
                    <td>${formatRecord(r)}</td>
                    <td>${r.pf || 0}</td>
                    <td>${r.pa || 0}</td>
                    <td>${diff > 0 ? `+${diff}` : diff}</td>
                  </tr>
                `;
              })
              .join('');

            return `
              <div class="online-div-block">
                <div class="online-div-title">${escapeHtml(conf.shortName)} • ${escapeHtml(div.shortName)}</div>
                <table class="online-stand-table">
                  <thead>
                    <tr><th>TEAM</th><th>REC</th><th>PF</th><th>PA</th><th>DIFF</th></tr>
                  </thead>
                  <tbody>${trs}</tbody>
                </table>
              </div>
            `;
          })
          .join('');
        return divHtml;
      }).join('');

      return `<div class="online-standings-grid">${confHtml}</div>`;
    }

    _renderGameBoxScore(lg, g) {
      const away = this.League.getTeam(g.away_team_id);
      const home = this.League.getTeam(g.home_team_id);
      const awayOwner = this._memberByTeam(away.id);
      const homeOwner = this._memberByTeam(home.id);
      const aBox = (g.box_score && g.box_score.away) || null;
      const hBox = (g.box_score && g.box_score.home) || null;
      const hasStats =
        (aBox && Object.keys(aBox).length > 0) || (hBox && Object.keys(hBox).length > 0);

      const val = (box, key) => (box && Number.isFinite(Number(box[key])) ? Number(box[key]) : 0);
      const fmtCompAtt = (box) => {
        const c = val(box, 'qbComp');
        const a = val(box, 'qbAtt');
        const pct = a > 0 ? Math.round((c / a) * 100) : 0;
        return `${c}/${a} (${pct}%)`;
      };
      const fmtKick = (box, mKey, aKey) => `${val(box, mKey)}/${val(box, aKey)}`;
      const fmtPunt = (box) => {
        const n = val(box, 'punts');
        if (n <= 0) return '0';
        const avg = (val(box, 'puntYards') / n).toFixed(1);
        return `${n} (${avg} avg)`;
      };

      const aTotalYds =
        val(aBox, 'qbPassYards') + val(aBox, 'rbYards') + val(aBox, 'qbRushYards');
      const hTotalYds =
        val(hBox, 'qbPassYards') + val(hBox, 'rbYards') + val(hBox, 'qbRushYards');
      const aTurnovers = val(aBox, 'qbInts') + val(aBox, 'qbFumbles') + val(aBox, 'rbFumbles');
      const hTurnovers = val(hBox, 'qbInts') + val(hBox, 'qbFumbles') + val(hBox, 'rbFumbles');

      const rows = [
        ['TOTAL YARDS', aTotalYds, hTotalYds],
        ['PASS COMP / ATT', fmtCompAtt(aBox), fmtCompAtt(hBox)],
        ['PASS YARDS', val(aBox, 'qbPassYards'), val(hBox, 'qbPassYards')],
        ['PASS TDS / INTS', `${val(aBox, 'qbPassTds')} / ${val(aBox, 'qbInts')}`, `${val(hBox, 'qbPassTds')} / ${val(hBox, 'qbInts')}`],
        ['RB RUSH (ATT / YDS / TD)', `${val(aBox, 'rbAtt')} / ${val(aBox, 'rbYards')} / ${val(aBox, 'rbTds')}`, `${val(hBox, 'rbAtt')} / ${val(hBox, 'rbYards')} / ${val(hBox, 'rbTds')}`],
        ['QB RUSH (ATT / YDS / TD)', `${val(aBox, 'qbRushAtt')} / ${val(aBox, 'qbRushYards')} / ${val(aBox, 'qbRushTds')}`, `${val(hBox, 'qbRushAtt')} / ${val(hBox, 'qbRushYards')} / ${val(hBox, 'qbRushTds')}`],
        ['YARDS AFTER CATCH', val(aBox, 'recYac'), val(hBox, 'recYac')],
        ['TURNOVERS LOST', aTurnovers, hTurnovers],
        ['DEF SACKS', val(aBox, 'defSacks'), val(hBox, 'defSacks')],
        ['FIELD GOALS', fmtKick(aBox, 'fgMade', 'fgAtt'), fmtKick(hBox, 'fgMade', 'fgAtt')],
        ['EXTRA POINTS', fmtKick(aBox, 'patMade', 'patAtt'), fmtKick(hBox, 'patMade', 'patAtt')],
        ['PUNTS', fmtPunt(aBox), fmtPunt(hBox)],
      ];

      const tableHtml = hasStats
        ? `
          <div class="online-boxscore-table">
            ${rows
              .map(
                ([label, av, hv]) => `
                  <div class="online-boxscore-row">
                    <span class="online-boxscore-val left">${av}</span>
                    <span class="online-boxscore-lbl">${label}</span>
                    <span class="online-boxscore-val right">${hv}</span>
                  </div>
                `
              )
              .join('')}
          </div>
        `
        : `<div class="season-slot-empty">Detailed box score wasn't recorded for this older H2H game. All newly completed games save full stats.</div>`;

      const awayWon = (g.away_score ?? 0) > (g.home_score ?? 0);
      const homeWon = (g.home_score ?? 0) > (g.away_score ?? 0);

      const wkLabel =
        (g.week || 1) > 16
          ? this._playoffRoundName(Math.max(1, g.week - 16))
          : `WEEK ${g.week}`;

      return `
        <div class="online-boxscore-card">
          <div class="online-boxscore-top">
            <span class="menu-label">${wkLabel} BOX SCORE ${g.is_h2h ? '• H2H' : ''}</span>
            <button type="button" class="hud-btn menu-back-btn" data-ol-action="close-boxscore">← BACK TO ${wkLabel}</button>
          </div>
          <div class="online-boxscore-header">
            <div class="online-boxscore-team ${awayWon ? 'winner' : ''}">
              ${this.League.getTeamLogoSvg(away.id, 38)}
              <div>
                <div class="online-boxscore-tname">${escapeHtml(away.fullName)}</div>
                <div class="online-boxscore-owner">${awayOwner ? escapeHtml(awayOwner.display_name) : 'CPU'} • AWAY</div>
              </div>
              <div class="online-boxscore-score">${g.away_score ?? 0}</div>
            </div>
            <div class="online-boxscore-vs">FINAL</div>
            <div class="online-boxscore-team right ${homeWon ? 'winner' : ''}">
              <div class="online-boxscore-score">${g.home_score ?? 0}</div>
              <div>
                <div class="online-boxscore-tname">${escapeHtml(home.fullName)}</div>
                <div class="online-boxscore-owner">${homeOwner ? escapeHtml(homeOwner.display_name) : 'CPU'} • HOME</div>
              </div>
              ${this.League.getTeamLogoSvg(home.id, 38)}
            </div>
          </div>
          ${tableHtml}
        </div>
      `;
    }

    _renderHubSchedule(lg) {
      if (this.selectedBoxScoreGameId) {
        const selected = this.games.find((x) => String(x.id) === String(this.selectedBoxScoreGameId));
        if (selected) {
          return this._renderGameBoxScore(lg, selected);
        }
        this.selectedBoxScoreGameId = null;
      }

      const wk = this.scheduleWeek || lg.current_week || 1;
      const regWeekBtns = Array.from({ length: 16 }, (_, i) => {
        const w = i + 1;
        return `<button class="online-wk-pill ${w === wk ? 'active' : ''}" data-ol-week="${w}">W${w}</button>`;
      });
      const maxGameWeek = this.games.reduce((mx, g) => Math.max(mx, g.week || 1), lg.current_week || 1);
      const poLabels = { 17: 'WC', 18: 'DIV', 19: 'CONF', 20: 'OWL' };
      for (let pw = 17; pw <= Math.min(20, maxGameWeek); pw++) {
        if (this.games.some((g) => g.week === pw) || lg.current_week >= pw) {
          regWeekBtns.push(
            `<button class="online-wk-pill ${pw === wk ? 'active' : ''}" data-ol-week="${pw}">${poLabels[pw]}</button>`
          );
        }
      }
      const weekBtns = regWeekBtns.join('');

      const wkGames = this.games.filter((g) => g.week === wk);
      const cards = wkGames
        .map((g) => {
          const away = this.League.getTeam(g.away_team_id);
          const home = this.League.getTeam(g.home_team_id);
          const awayOwner = this._memberByTeam(away.id);
          const homeOwner = this._memberByTeam(home.id);
          const isFinal = g.status === 'final';
          const scoreTxt = isFinal
            ? `${g.away_score} – ${g.home_score}`
            : g.status === 'in_progress'
            ? g.away_score != null && g.home_score != null
              ? `LIVE ${g.away_score} – ${g.home_score}`
              : 'IN PROGRESS'
            : 'SCHEDULED';
          const clickAttrs = isFinal
            ? `data-ol-action="view-boxscore" data-game-id="${g.id}" role="button" tabindex="0"`
            : '';
          return `
            <div class="online-sched-card ${g.is_h2h ? 'h2h' : ''} ${isFinal ? 'clickable' : ''}" ${clickAttrs}>
              <div class="online-sched-team">
                ${this.League.getTeamLogoSvg(away.id, 24)}
                <span>${away.abbr}${awayOwner ? ` (${escapeHtml(awayOwner.display_name)})` : ''}</span>
              </div>
              <div class="online-sched-mid">
                <span class="online-sched-score">${scoreTxt}</span>
                ${g.is_h2h ? '<span class="online-h2h-tag">H2H</span>' : ''}
                ${isFinal ? '<span class="online-sched-stats-hint">STATS ▸</span>' : ''}
              </div>
              <div class="online-sched-team right">
                <span>${home.abbr}${homeOwner ? ` (${escapeHtml(homeOwner.display_name)})` : ''}</span>
                ${this.League.getTeamLogoSvg(home.id, 24)}
              </div>
            </div>
          `;
        })
        .join('');

      return `
        <div class="online-week-bar">${weekBtns}</div>
        <div class="online-sched-list">${cards || '<div class="season-slot-empty">No games scheduled.</div>'}</div>
      `;
    }
  }

  global.QBOnlineLeague = {
    OnlineLeagueController,
  };
})(window);
