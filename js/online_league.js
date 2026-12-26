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
      this.hubTab = 'matchup'; // matchup | standings | schedule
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
        this.games = gms || [];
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
        if (!record) throw new Error('That position has already been drafted for this team.');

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
        const draftedRosters =
          useDraftedRosters &&
          lg.league_state &&
          lg.league_state.draft &&
          lg.league_state.draft.rosters
            ? lg.league_state.draft.rosters
            : null;
        const rosters = draftedRosters || this.Engine.generateRandomizedRosters(allTeamIds);
        const schedule = this.League.generateSchedule();
        const humanTeams = new Set(this.members.map((m) => m.team_id));

        const gameRows = [];
        for (const wk of schedule) {
          for (const g of wk.games) {
            const isH2H = humanTeams.has(g.home) && humanTeams.has(g.away);
            gameRows.push({
              league_id: lg.id,
              season_number: lg.season_number || 1,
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

        const { error: updErr } = await client
          .from('leagues')
          .update({
            status: 'regular_season',
            current_week: 1,
            league_state: {
              ...(lg.league_state || {}),
              rosters,
            },
          })
          .eq('id', lg.id);
        if (updErr) throw updErr;

        await this._openLeague(lg.id);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.statusMsg = null;
        this.loading = false;
        this.render();
      }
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
      const rosters = (lg.league_state && lg.league_state.rosters) || {};
      const settings = lg.settings || {};

      const userOffMod =
        rosters[myMem.team_id] && rosters[oppId]
          ? this.Engine.computeMatchupModifiers(rosters[myMem.team_id], rosters[oppId])
          : null;
      const cpuOffMod =
        rosters[oppId] && rosters[myMem.team_id]
          ? this.Engine.computeMatchupModifiers(rosters[oppId], rosters[myMem.team_id])
          : null;

      const theme = {
        primary: homeTeam.primary,
        secondary: homeTeam.secondary,
        accent: homeTeam.accent,
        endZoneLabel: homeTeam.name.toUpperCase(),
        midfieldAbbr: homeTeam.abbr,
      };

      this.overlayEl.classList.add('hidden');

      const ctx = {
        quarterDuration: (settings.quarterLengthMin || 10) * 60,
        isPlayoff: false,
        isSuperbOwl: false,
        difficulty: settings.difficulty || 'easy',
        weather: game.weather || { mode: 'off', mph: 0 },
        userOffMod,
        cpuOffMod,
        theme,
        onSaveProgress: () => {},
        onAbort: () => {
          this.overlayEl.classList.remove('hidden');
          const menuEl = document.getElementById('menu-overlay');
          if (menuEl) menuEl.classList.add('hidden');
          this._openLeague(lg.id);
        },
        onComplete: (res) => {
          this._submitGameResult(lg, game, myMem, isUserHome, res);
        },
      };

      global.qbGame.startSeasonGame(ctx);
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
        const rosters = (lg.league_state && lg.league_state.rosters) || {};
        const qMin = (lg.settings && lg.settings.quarterLengthMin) || 10;
        const wkGames = this.games.filter(
          (g) => g.week === lg.current_week && g.status !== 'final'
        );

        for (const g of wkGames) {
          const sim = this.Engine.simulateCpuGame(g.home_team_id, g.away_team_id, rosters, {
            quarterLengthMin: qMin,
            weather: g.weather,
            isPlayoff: false,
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
        }

        const isLastWeek = lg.current_week >= 16;
        const { error: lgErr } = await client
          .from('leagues')
          .update({
            current_week: isLastWeek ? 16 : lg.current_week + 1,
            status: isLastWeek ? 'complete' : 'regular_season',
          })
          .eq('id', lg.id);
        if (lgErr) throw lgErr;

        this.statusMsg = isLastWeek
          ? 'Regular season complete!'
          : `Advanced to Week ${lg.current_week + 1}!`;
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
                const stage =
                  league.status === 'lobby'
                    ? 'LOBBY (WAITING TO START)'
                    : league.status === 'draft'
                    ? myPick
                      ? 'YOUR PICK ON THE CLOCK!'
                      : 'ASYNC SNAKE DRAFT IN PROGRESS'
                    : league.status === 'complete'
                    ? 'SEASON COMPLETE'
                    : `WEEK ${league.current_week} OF 16`;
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
            <div class="season-kicker">SHARED MULTIPLAYER • BETA</div>
            <h2 class="season-heading">ONLINE LEAGUES</h2>
          </div>
          <div class="online-top-actions">
            <button class="online-profile-pill" data-ol-action="toggle-profile-edit" title="Rename online user">👤 ${escapeHtml(curName)} ✎</button>
            <button class="hud-btn" data-ol-action="refresh-home">REFRESH</button>
            <button class="hud-btn" data-ol-action="back-solo">← SOLO SEASONS</button>
          </div>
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
          <button class="hud-btn" data-ol-action="back-home">← BACK</button>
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
          <button class="hud-btn" data-ol-action="back-home">← BACK</button>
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
            <button class="hud-btn" data-ol-action="back-home">← LEAGUES</button>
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
              <div class="season-kicker">${escapeHtml(lg.name)} • CODE ${escapeHtml(lg.code)}</div>
              <h2 class="season-heading">DRAFT COMPLETE — POWER RANKINGS</h2>
            </div>
            <div class="online-top-actions">
              <button class="hud-btn" data-ol-action="refresh-draft">REFRESH</button>
              <button class="hud-btn" data-ol-action="back-home">← LEAGUES</button>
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
                ? `<button class="season-btn primary" data-ol-action="launch-season-from-draft" ${this.loading ? 'disabled' : ''}>LAUNCH 16-WEEK SEASON</button>`
                : `<div class="online-wait-note">Draft finished! Waiting for commissioner to launch Week 1...</div>`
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

      let revealHtml = '';
      if (this.lastDraftReveal) {
        const rev = this.lastDraftReveal;
        const revTeam = this.League.getTeam(rev.teamId);
        const archLabel =
          rev.archetype && this.Engine.QB_ARCHETYPES[rev.archetype]
            ? ` • ${this.Engine.QB_ARCHETYPES[rev.archetype].label.toUpperCase()}`
            : '';
        revealHtml = `
          <div class="online-draft-reveal">
            <strong>PICK #${rev.overall} (${revTeam.abbr}):</strong>
            ${rev.posId} — Rank #${rev.rank} (${rev.grade})${archLabel}
            ${rev.tag ? `<span class="season-pill gold">${escapeHtml(rev.tag)}</span>` : ''}
          </div>
        `;
      }

      const posCardsHtml = this.Engine.POSITIONS.map((p) => {
        const drafted = myRoster[p.id];
        const pool = draft.pools[p.id] || [];
        const bestAvail = pool.length > 0 ? `#${pool[0]}` : '--';
        if (drafted) {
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
        const canPick = isMyTurn && !this.loading;
        return `
          <button
            type="button"
            class="online-draft-pos ${canPick ? 'pickable' : 'locked'}"
            data-draft-pos="${p.id}"
            ${canPick ? '' : 'disabled'}
          >
            <div class="online-draft-pos-top">
              <span class="online-draft-pos-id">${p.id}</span>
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
                return `
                  <div class="online-draft-feed-row ${own ? 'human' : ''}">
                    <span class="online-draft-pick-num">#${rec.overall}</span>
                    ${this.League.getTeamLogoSvg(t.id, 20)}
                    <span class="online-draft-feed-team">${t.abbr}${own ? ` (${escapeHtml(own.display_name)})` : ''}</span>
                    <span class="online-draft-feed-pos">${rec.posId} #${rec.rank} (${rec.grade})</span>
                    ${rec.tag ? `<span class="online-owner-tag">${escapeHtml(rec.tag)}</span>` : ''}
                  </div>
                `;
              })
              .join('');

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">${escapeHtml(lg.name)} • ASYNC SNAKE DRAFT • ROUND ${slot.round} OF 8</div>
            <h2 class="season-heading">PICK #${slot.overall} OF 128</h2>
          </div>
          <div class="online-top-actions">
            <button class="hud-btn" data-ol-action="refresh-draft">REFRESH</button>
            <button class="hud-btn" data-ol-action="back-home">← LEAGUES</button>
          </div>
        </div>
        ${this._bannerHtml()}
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
        <div class="online-subhead">YOUR ROSTER (${escapeHtml(myTeam.fullName)}) — ${isMyTurn ? 'CLICK A POSITION TO DRAFT' : 'WAIT FOR YOUR TURN'}</div>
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

    _renderHub() {
      const lg = this.activeLeague;
      const myMem = this._getMyMember();
      if (!lg || !myMem) return;
      const isCommish = lg.commissioner_id === this.userId;

      let tabBody = '';
      if (this.hubTab === 'matchup') {
        tabBody = this._renderHubMatchup(lg, myMem, isCommish);
      } else if (this.hubTab === 'standings') {
        tabBody = this._renderHubStandings(lg);
      } else {
        tabBody = this._renderHubSchedule(lg);
      }

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">${escapeHtml(lg.name)} • CODE ${escapeHtml(lg.code)} • ${lg.status === 'complete' ? 'SEASON COMPLETE' : `WEEK ${lg.current_week} OF 16`}</div>
            <h2 class="season-heading">${escapeHtml(this.League.getTeam(myMem.team_id).fullName)}</h2>
          </div>
          <div class="online-top-actions">
            <button class="hud-btn" data-ol-action="refresh-hub">REFRESH</button>
            <button class="hud-btn" data-ol-action="back-home">← LEAGUES</button>
          </div>
        </div>
        ${this._bannerHtml()}
        <div class="season-tabs">
          <button class="season-tab ${this.hubTab === 'matchup' ? 'active' : ''}" data-ol-tab="matchup">MATCHUP</button>
          <button class="season-tab ${this.hubTab === 'standings' ? 'active' : ''}" data-ol-tab="standings">STANDINGS</button>
          <button class="season-tab ${this.hubTab === 'schedule' ? 'active' : ''}" data-ol-tab="schedule">SCHEDULE</button>
        </div>
        ${tabBody}
      `;

      this.rootEl.querySelectorAll('[data-ol-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.hubTab = btn.dataset.olTab;
          this.render();
        });
      });

      this.rootEl.querySelectorAll('[data-ol-week]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.scheduleWeek = Number(btn.dataset.olWeek) || 1;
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
          } else if (act === 'advance-week') {
            this._handleAdvanceWeek();
          }
        });
      });
    }

    _renderHubMatchup(lg, myMem, isCommish) {
      const wkGames = this.games.filter((g) => g.week === lg.current_week);
      const myGame = wkGames.find(
        (g) => g.home_team_id === myMem.team_id || g.away_team_id === myMem.team_id
      );

      let matchupCard = `<div class="season-slot-empty">Season complete! Check final Standings and Schedule.</div>`;
      if (myGame && lg.status !== 'complete') {
        const homeTeam = this.League.getTeam(myGame.home_team_id);
        const awayTeam = this.League.getTeam(myGame.away_team_id);
        const homeOwner = this._memberByTeam(myGame.home_team_id);
        const awayOwner = this._memberByTeam(myGame.away_team_id);
        const isUserHome = myGame.home_team_id === myMem.team_id;
        const alreadySubmitted = isUserHome
          ? Boolean(myGame.home_submitted_by)
          : Boolean(myGame.away_submitted_by);
        const rosters = (lg.league_state && lg.league_state.rosters) || {};
        const homeOvr = rosters[homeTeam.id] ? this.Engine.computeTeamOverall(rosters[homeTeam.id]) : 75;
        const awayOvr = rosters[awayTeam.id] ? this.Engine.computeTeamOverall(rosters[awayTeam.id]) : 75;
        const weather = myGame.weather || { mode: 'off', mph: 0 };
        const weatherLabel =
          weather.mode === 'off'
            ? 'CALM / DOME'
            : `${weather.mode.toUpperCase()} (${weather.mph || 0} MPH)`;

        let actionBlock = '';
        if (myGame.status === 'final') {
          actionBlock = `<div class="online-final-banner">FINAL: ${awayTeam.abbr} ${myGame.away_score} – ${myGame.home_score} ${homeTeam.abbr}</div>`;
        } else if (myGame.is_h2h && alreadySubmitted) {
          const oppName = isUserHome
            ? (awayOwner ? awayOwner.display_name : 'Opponent')
            : (homeOwner ? homeOwner.display_name : 'Opponent');
          actionBlock = `<div class="online-wait-note">Your score is locked in! Waiting for ${escapeHtml(oppName)} to play their half...</div>`;
        } else {
          actionBlock = `<button class="season-btn primary" data-ol-action="play-week-game" ${this.loading ? 'disabled' : ''}>PLAY WEEK ${lg.current_week} GAME</button>`;
        }

        matchupCard = `
          <div class="online-matchup-card">
            <div class="online-matchup-kicker">WEEK ${lg.current_week} ${myGame.is_h2h ? '• HEAD-TO-HEAD VS FRIEND!' : '• VS CPU'} • ${weatherLabel}</div>
            <div class="online-matchup-teams">
              <div class="online-matchup-side">
                ${this.League.getTeamLogoSvg(awayTeam.id, 52)}
                <div class="online-matchup-name">${escapeHtml(awayTeam.fullName)}</div>
                <div class="online-matchup-meta">AWAY • OVR ${awayOvr} • ${awayOwner ? escapeHtml(awayOwner.display_name) : 'CPU'}</div>
              </div>
              <div class="online-matchup-vs">@</div>
              <div class="online-matchup-side">
                ${this.League.getTeamLogoSvg(homeTeam.id, 52)}
                <div class="online-matchup-name">${escapeHtml(homeTeam.fullName)}</div>
                <div class="online-matchup-meta">HOME • OVR ${homeOvr} • ${homeOwner ? escapeHtml(homeOwner.display_name) : 'CPU'}</div>
              </div>
            </div>
            <div class="online-matchup-actions">${actionBlock}</div>
          </div>
        `;
      }

      // Weekly human completion tracker
      const humanChecks = this.members
        .map((m) => {
          const team = this.League.getTeam(m.team_id);
          const g = wkGames.find((x) => x.home_team_id === m.team_id || x.away_team_id === m.team_id);
          let badge = '<span class="season-pill">PENDING</span>';
          if (g) {
            const isHome = g.home_team_id === m.team_id;
            const submitted = g.status === 'final' || (isHome ? Boolean(g.home_submitted_by) : Boolean(g.away_submitted_by));
            if (g.status === 'final') {
              badge = `<span class="season-pill gold">FINAL ${g.away_score}–${g.home_score}</span>`;
            } else if (submitted) {
              badge = `<span class="season-pill gold">SUBMITTED</span>`;
            }
          }
          return `
            <div class="online-member-row compact">
              <div class="online-member-left">
                ${this.League.getTeamLogoSvg(team.id, 26)}
                <span class="online-member-name">${escapeHtml(m.display_name)} (${team.abbr})</span>
              </div>
              ${badge}
            </div>
          `;
        })
        .join('');

      const commishBar =
        isCommish && lg.status !== 'complete'
          ? `
            <div class="online-commish-bar">
              <span class="online-commish-note">Commissioner: Advance when friends finish Week ${lg.current_week} (sims remaining CPU games).</span>
              <button class="season-btn primary" data-ol-action="advance-week" ${this.loading ? 'disabled' : ''}>ADVANCE TO WEEK ${lg.current_week >= 16 ? 'FINAL' : lg.current_week + 1}</button>
            </div>
          `
          : '';

      return `
        ${matchupCard}
        <div class="online-subhead">WEEK ${lg.current_week} LEAGUE PROGRESS</div>
        <div class="online-member-list">${humanChecks}</div>
        ${commishBar}
      `;
    }

    _renderHubStandings() {
      const schedule = buildScheduleFromGames(this.games);
      const rows = this.Engine.computeStandings(schedule);

      const confHtml = this.League.CONFERENCES.map((conf) => {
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
                return `
                  <tr class="${owner ? 'online-human-row' : ''}">
                    <td>
                      <div class="online-stand-team">
                        ${this.League.getTeamLogoSvg(t.id, 22)}
                        <span>${escapeHtml(t.city)} ${escapeHtml(t.name)}</span>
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

    _renderHubSchedule(lg) {
      const wk = this.scheduleWeek || lg.current_week || 1;
      const weekBtns = Array.from({ length: 16 }, (_, i) => {
        const w = i + 1;
        return `<button class="online-wk-pill ${w === wk ? 'active' : ''}" data-ol-week="${w}">W${w}</button>`;
      }).join('');

      const wkGames = this.games.filter((g) => g.week === wk);
      const cards = wkGames
        .map((g) => {
          const away = this.League.getTeam(g.away_team_id);
          const home = this.League.getTeam(g.home_team_id);
          const awayOwner = this._memberByTeam(away.id);
          const homeOwner = this._memberByTeam(home.id);
          const scoreTxt =
            g.status === 'final'
              ? `${g.away_score} – ${g.home_score}`
              : g.status === 'in_progress'
              ? 'IN PROGRESS'
              : 'SCHEDULED';
          return `
            <div class="online-sched-card ${g.is_h2h ? 'h2h' : ''}">
              <div class="online-sched-team">
                ${this.League.getTeamLogoSvg(away.id, 24)}
                <span>${away.abbr}${awayOwner ? ` (${escapeHtml(awayOwner.display_name)})` : ''}</span>
              </div>
              <div class="online-sched-mid">
                <span class="online-sched-score">${scoreTxt}</span>
                ${g.is_h2h ? '<span class="online-h2h-tag">H2H</span>' : ''}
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
