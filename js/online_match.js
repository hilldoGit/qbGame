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

  function generateCode(len = 6) {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return out;
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function formatSpot(yd, flipForDefense = false) {
    const y = Math.round(yd || 25);
    if (y >= 100) return 'END ZONE';
    if (y <= 0) return flipForDefense ? 'OPP 1' : 'OWN 1';
    if (y === 50) return '50 YD';
    if (y < 50) return `${flipForDefense ? 'OPP' : 'OWN'} ${y}`;
    return `${flipForDefense ? 'OWN' : 'OPP'} ${100 - y}`;
  }

  function formatPlayDescription(play, viewerRole = null) {
    if (!play) return '';
    const who = play.offenseName || 'Offense';
    const type = String(play.type || '').toUpperCase();
    const yds = Number.isFinite(play.yards) ? Math.round(play.yards) : 0;
    const absYds = Math.abs(yds);
    const ydWord = absYds === 1 ? 'yd' : 'yds';
    const flip = Boolean(
      viewerRole &&
        viewerRole !== 'watcher' &&
        play.offenseSide &&
        viewerRole !== play.offenseSide
    );
    const startSpot = formatSpot(play.startYardLine, flip);
    const endSpot = formatSpot(play.endYardLine, flip);

    if (type === 'COMPLETE') {
      const yac = Number.isFinite(play.yacYards) ? Math.round(play.yacYards) : 0;
      const yacTag = yac > 0 ? ` (${yac} YAC)` : '';
      if (play.isTouchdown) return `${who} passes ${absYds} ${ydWord}${yacTag} for a TOUCHDOWN!`;
      if (yds > 0) return `${who} passes ${yds} ${ydWord}${yacTag} to ${endSpot}`;
      if (yds === 0) return `${who} passes for no gain at ${endSpot}`;
      return `${who} pass lost ${absYds} ${ydWord} to ${endSpot}`;
    }
    if (type === 'RUN') {
      if (play.isTouchdown) return `${who} runs ${absYds} ${ydWord} for a TOUCHDOWN!`;
      if (yds > 0) return `${who} runs ${yds} ${ydWord} to ${endSpot}`;
      if (yds === 0) return `${who} runs for no gain at ${endSpot}`;
      return `${who} stuffed for -${absYds} ${ydWord} at ${endSpot}`;
    }
    if (type === 'INCOMPLETE') {
      return `${who} pass incomplete at ${startSpot}`;
    }
    if (type === 'INTERCEPTION') {
      return `${who} pass INTERCEPTED at ${endSpot}!`;
    }
    if (type === 'SACK') {
      return `${who} SACKED for -${absYds || 5} ${ydWord} at ${endSpot}`;
    }
    if (type === 'FUMBLE') {
      return `${who} FUMBLED at ${endSpot}!`;
    }
    if (type === 'TWO_PT') {
      return play.good
        ? `${who} 2-PT CONVERSION — GOOD! (+2)`
        : `${who} 2-PT CONVERSION — NO GOOD!`;
    }
    if (type === 'FG') {
      const dist = play.kickYards || absYds || 35;
      return play.good
        ? `${who} kicks a ${dist}-yd FIELD GOAL — GOOD! (+3)`
        : `${who} ${dist}-yd FIELD GOAL — NO GOOD!`;
    }
    if (type === 'XP') {
      const dist = play.kickYards || 33;
      return play.good
        ? `${who} EXTRA POINT (${dist} yds) — GOOD! (+1)`
        : `${who} EXTRA POINT (${dist} yds) — NO GOOD!`;
    }
    if (type === 'PUNT') {
      if (play.touchback) return `${who} punts ${absYds} ${ydWord} (Touchback)`;
      return `${who} punts ${absYds} ${ydWord} to ${endSpot}`;
    }
    if (type === 'SPIKE') {
      return `${who} spikes the ball at ${startSpot}`;
    }
    if (type === 'KNEEL') {
      return `${who} kneels at ${endSpot}`;
    }
    return `${who}: ${play.label || play.type || 'Play'}`;
  }

  class OnlineMatchController {
    constructor() {
      this.overlayEl = document.getElementById('season-overlay');
      this.rootEl = document.getElementById('season-root');
      this.userId = null;
      this.view = 'home'; // home | create | join | room
      this.homeTab = 'active'; // active | archived
      this.roomTab = 'replay'; // replay | drive
      this.loading = false;
      this.errorMsg = null;
      this.statusMsg = null;

      this.myMatches = [];
      this.allLoadedMatches = [];
      this.activeMatch = null;
      this.pollTimer = null;
      this.replayRaf = null;
      this.statusTimer = null;
      this.editingProfile = false;
      this.confirmDeleteMatchId = null;
      this.onReturnCallback = null;

      this.createForm = {
        displayName: this._loadDisplayName(),
        teamId: 'chi',
        difficulty: 'easy',
        quarterLengthMin: 5,
      };
      this.joinCode = '';
      this.joinPreview = null;
      this.joinForm = {
        displayName: this._loadDisplayName(),
        teamId: 'mil',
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

    _loadHiddenMatches() {
      try {
        const raw = global.localStorage.getItem('qbGame.hiddenMatches');
        const arr = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(arr) ? arr : []);
      } catch (_e) {
        return new Set();
      }
    }

    _hideMatchLocally(matchId) {
      try {
        const set = this._loadHiddenMatches();
        set.add(matchId);
        global.localStorage.setItem('qbGame.hiddenMatches', JSON.stringify(Array.from(set).slice(-50)));
      } catch (_e) {
        // Ignore storage errors
      }
    }

    _unhideMatchLocally(matchId) {
      try {
        const set = this._loadHiddenMatches();
        set.delete(matchId);
        global.localStorage.setItem('qbGame.hiddenMatches', JSON.stringify(Array.from(set).slice(-50)));
      } catch (_e) {
        // Ignore storage errors
      }
    }

    _buildInviteUrl(code) {
      return `${global.location.origin}${global.location.pathname}?match=${encodeURIComponent(code)}`;
    }

    async _shareMatchLink(code) {
      const url = this._buildInviteUrl(code);
      if (navigator.share) {
        try {
          await navigator.share({
            title: 'QB Passing Game — Online 1v1 Match',
            text: `Join or watch my QB Passing Game match (Code: ${code})`,
            url,
          });
          this._setStatus(`Shared invite link for ${code}!`);
          this.render();
          return;
        } catch (_e) {
          // User canceled share or unsupported -> fall back to copy
        }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(url);
          this._setStatus(`Copied invite link (${code})! Paste it in your group chat.`);
          this.render();
          return;
        } catch (_e) {
          // Ignore
        }
      }
      this._setStatus(`Share link: ${url}`, 6000);
      this.render();
    }

    async openWithCode(code) {
      await this.open(null);
      if (!this.userId) return;
      this.joinCode = String(code || '').trim().toUpperCase();
      this.view = 'join';
      await this._handleLookupMatchCode();
    }

    _friendlyError(err) {
      const msg = (err && (err.message || err.error_description)) || String(err || 'Unknown error');
      if (/anonymous/i.test(msg) && /disabled/i.test(msg)) {
        return 'Anonymous sign-ins are disabled in Supabase. Enable "Allow anonymous sign-ins" in Supabase Dashboard → Authentication → Providers.';
      }
      return msg;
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

    _stopTimers() {
      if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
      }
      if (this.replayRaf) {
        cancelAnimationFrame(this.replayRaf);
        this.replayRaf = null;
      }
      if (this.statusTimer) {
        clearTimeout(this.statusTimer);
        this.statusTimer = null;
      }
    }

    closeToMenu() {
      this._stopTimers();
      if (typeof this.onReturnCallback === 'function') {
        const cb = this.onReturnCallback;
        this.onReturnCallback = null;
        cb();
        return;
      }
      if (this.overlayEl) this.overlayEl.classList.add('hidden');
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.remove('hidden');
      if (global.qbGame && typeof global.qbGame._refreshHomeHub === 'function') {
        global.qbGame._refreshHomeHub();
      }
    }

    async openMatchDirect(matchId) {
      this._stopTimers();
      this.onReturnCallback = null;
      if (this.overlayEl) this.overlayEl.classList.remove('hidden');
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');

      this.view = 'room';
      this.activeMatch = null;
      this.errorMsg = null;
      this.statusMsg = null;
      this.loading = true;
      this.render();

      try {
        const session = await this.Supa.ensureSession();
        this.userId = session && session.user ? session.user.id : null;
        if (!this.userId) throw new Error('Could not start anonymous session.');
        await this._openMatchById(matchId);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.loading = false;
        this.view = 'home';
        this.render();
      }
    }

    async open(onReturnCallback = null) {
      this._stopTimers();
      this.onReturnCallback = onReturnCallback;
      if (this.overlayEl) this.overlayEl.classList.remove('hidden');
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');

      this.view = 'home';
      this.errorMsg = null;
      this.statusMsg = null;
      this.loading = true;
      this.render();

      try {
        const session = await this.Supa.ensureSession();
        this.userId = session && session.user ? session.user.id : null;
        if (!this.userId) throw new Error('Could not start anonymous session.');
        await this._loadMyMatches();
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
      } finally {
        this.loading = false;
        this.render();
      }
    }

    async openForLeagueH2H({ league, game, members, onBack }) {
      this._stopTimers();
      this.onReturnCallback = onBack || null;
      if (this.overlayEl) this.overlayEl.classList.remove('hidden');
      const menuEl = document.getElementById('menu-overlay');
      if (menuEl) menuEl.classList.add('hidden');

      this.view = 'room';
      this.activeMatch = null;
      this.loading = true;
      this.errorMsg = null;
      this.statusMsg = 'Opening head-to-head match room...';
      this.render();

      try {
        const session = await this.Supa.ensureSession();
        this.userId = session && session.user ? session.user.id : null;
        const client = this.Supa.getClient();

        // Check if an online_match already exists for this league_game_id
        const { data: existing, error: findErr } = await client
          .from('online_matches')
          .select('*')
          .eq('league_game_id', game.id)
          .maybeSingle();
        if (findErr) throw findErr;

        if (existing) {
          this.activeMatch = existing;
          this.statusMsg = null;
          this.loading = false;
          this.render();
          this._syncPoll();
          return;
        }

        // Create linked same-game match for both human league members
        const homeMem = members.find((m) => m.team_id === game.home_team_id);
        const awayMem = members.find((m) => m.team_id === game.away_team_id);
        if (!homeMem || !awayMem) {
          throw new Error('Both teams must be human-controlled for a live H2H match.');
        }

        // Watchers shouldn't create/start a match room before either participant opens it
        if (this.userId !== homeMem.user_id && this.userId !== awayMem.user_id) {
          throw new Error('This H2H match has not started yet. Check back once a player opens it!');
        }

        const qMin = (league.settings && league.settings.quarterLengthMin) || 10;
        const qDur = qMin * 60;
        const isPlayoffGame = league.status === 'playoffs' || (game.week || 1) > 16;
        const isSuperbOwl = isPlayoffGame && game.week === 20;
        const baseRosters = (league.league_state && league.league_state.rosters) || {};
        const hcps = (league.league_state && league.league_state.handicaps) || {};
        const rosters =
          this.Engine && typeof this.Engine.applyLeagueHandicaps === 'function'
            ? this.Engine.applyLeagueHandicaps(baseRosters, hcps)
            : baseRosters;
        const initState = {
          quarter: 1,
          quarterDuration: qDur,
          clockSec: qDur,
          possession: 'home',
          firstHalfReceiver: 'home',
          homeScore: 0,
          awayScore: 0,
          homeTimeouts: 3,
          awayTimeouts: 3,
          yardLine: 25,
          down: 1,
          yardsToGo: 10,
          playNumber: 0,
          midDrive: false,
        };

        let created = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          const code = generateCode(6);
          const { data, error } = await client
            .from('online_matches')
            .insert({
              code,
              league_game_id: game.id,
              status: 'active',
              home_user_id: homeMem.user_id,
              home_name: homeMem.display_name,
              home_team_id: homeMem.team_id,
              away_user_id: awayMem.user_id,
              away_name: awayMem.display_name,
              away_team_id: awayMem.team_id,
              settings: {
                difficulty: (league.settings && league.settings.difficulty) || 'easy',
                quarterLengthMin: qMin,
                isPlayoff: isPlayoffGame,
                isSuperbOwl,
                weather: game.weather || { mode: 'off', mph: 0 },
                rosters: {
                  [homeMem.team_id]: rosters[homeMem.team_id] || null,
                  [awayMem.team_id]: rosters[awayMem.team_id] || null,
                },
              },
              game_state: initState,
              last_play: null,
              drive_summary: [],
            })
            .select()
            .single();
          if (!error && data) {
            created = data;
            break;
          }
          if (error && error.code !== '23505') throw error;
        }
        if (!created) throw new Error('Could not create H2H match room.');
        // Mark the linked league_games row in_progress so league mates see it LIVE
        client
          .from('league_games')
          .update({
            status: 'in_progress',
            home_score: 0,
            away_score: 0,
            box_score: {
              ...(game.box_score || {}),
              live: {
                quarter: 1,
                clockSec: qDur,
                down: 1,
                yardsToGo: 10,
                yardLine: 25,
                homeScore: 0,
                awayScore: 0,
              },
            },
          })
          .eq('id', game.id)
          .eq('status', 'scheduled')
          .then(() => {})
          .catch(() => {});
        this.activeMatch = created;
        this.statusMsg = null;
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.statusMsg = null;
      } finally {
        this.loading = false;
        this.render();
        this._syncPoll();
      }
    }

    async _loadMyMatches() {
      const client = this.Supa.getClient();
      const { data, error } = await client
        .from('online_matches')
        .select('*')
        .or(`home_user_id.eq.${this.userId},away_user_id.eq.${this.userId}`)
        .order('updated_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      this.allLoadedMatches = data || [];
      const hidden = this._loadHiddenMatches();
      this.myMatches = this.allLoadedMatches.filter((m) => !hidden.has(m.id));
    }

    _handleArchiveMatch(matchId) {
      this._hideMatchLocally(matchId);
      const hidden = this._loadHiddenMatches();
      this.myMatches = this.allLoadedMatches.filter((m) => !hidden.has(m.id));
      this.confirmDeleteMatchId = null;
      this._setStatus('Match archived (viewable in Archived tab for 24h).');
      this.render();
    }

    _handleRestoreMatch(matchId) {
      this._unhideMatchLocally(matchId);
      const hidden = this._loadHiddenMatches();
      this.myMatches = this.allLoadedMatches.filter((m) => !hidden.has(m.id));
      this.confirmDeleteMatchId = null;
      this._setStatus('Match restored to Active list!');
      this.render();
    }

    async _handleDeleteMatchPermanently(matchId) {
      const match = this.allLoadedMatches.find((m) => m.id === matchId);
      if (!match || match.home_user_id !== this.userId) return;
      this.loading = true;
      this.errorMsg = null;
      this.render();
      try {
        const client = this.Supa.getClient();
        const { error } = await client.from('online_matches').delete().eq('id', matchId);
        if (error) throw error;
        this._unhideMatchLocally(matchId);
        await this._loadMyMatches();
        this.confirmDeleteMatchId = null;
        this._setStatus('Match permanently deleted.');
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
      } finally {
        this.loading = false;
        this.render();
      }
    }

    async _handleRematch() {
      const m = this.activeMatch;
      if (!m || m.status !== 'final' || m.league_game_id || !m.away_user_id) return;
      const role = this._getMyRole(m);
      if (role === 'watcher') return;

      this.loading = true;
      this.errorMsg = null;
      this.statusMsg = 'Creating instant rematch...';
      this.render();

      try {
        const client = this.Supa.getClient();
        const settings = m.settings || {};
        const qMin = settings.quarterLengthMin || 5;
        const qDur = qMin * 60;
        const isCurrentHome = role === 'home';
        const myName = isCurrentHome ? m.home_name : m.away_name;
        const myTeam = isCurrentHome ? m.home_team_id : m.away_team_id;
        const oppId = isCurrentHome ? m.away_user_id : m.home_user_id;
        const oppName = isCurrentHome ? m.away_name : m.home_name;
        const oppTeam = isCurrentHome ? m.away_team_id : m.home_team_id;

        const initState = {
          quarter: 1,
          quarterDuration: qDur,
          clockSec: qDur,
          possession: 'home',
          firstHalfReceiver: 'home',
          homeScore: 0,
          awayScore: 0,
          homeTimeouts: 3,
          awayTimeouts: 3,
          yardLine: 25,
          down: 1,
          yardsToGo: 10,
          playNumber: 0,
          midDrive: false,
        };

        let created = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          const code = generateCode(6);
          const { data, error } = await client
            .from('online_matches')
            .insert({
              code,
              status: 'active',
              home_user_id: this.userId,
              home_name: myName,
              home_team_id: myTeam,
              away_user_id: oppId,
              away_name: oppName,
              away_team_id: oppTeam,
              settings,
              game_state: initState,
              last_play: null,
              drive_summary: [],
            })
            .select()
            .single();
          if (!error && data) {
            created = data;
            break;
          }
          if (error && error.code !== '23505') throw error;
        }
        if (!created) throw new Error('Could not create rematch.');
        this.statusMsg = `Rematch created (Code: ${created.code})! Share the link or start your opening drive.`;
        await this._openMatchById(created.id);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.statusMsg = null;
        this.loading = false;
        this.render();
      }
    }

    async _openMatchById(matchId) {
      this._stopTimers();
      this.loading = true;
      this.errorMsg = null;
      this.statusMsg = null;
      this.view = 'room';
      this.render();

      try {
        const client = this.Supa.getClient();
        const { data, error } = await client
          .from('online_matches')
          .select('*')
          .eq('id', matchId)
          .single();
        if (error) throw error;
        this.activeMatch = data;
        if (data && data.status === 'final') {
          this.roomTab = 'stats';
        } else if (this.roomTab === 'stats') {
          this.roomTab = 'replay';
        }
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
      } finally {
        this.loading = false;
        this.render();
        this._syncPoll();
      }
    }

    _getMyRole(match) {
      if (!match || !this.userId) return 'watcher';
      if (match.home_user_id === this.userId) return 'home';
      if (match.away_user_id === this.userId) return 'away';
      return 'watcher';
    }

    _syncPoll() {
      if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
      }
      if (this.view !== 'room' || !this.activeMatch) return;
      const m = this.activeMatch;
      if (m.status === 'final') return;
      const role = this._getMyRole(m);
      const gs = m.game_state || {};
      const isMyTurn = m.status === 'active' && role === gs.possession;
      // Poll every 5s only while tab is visible and waiting on opponent/watching
      if (!isMyTurn) {
        this.pollTimer = setInterval(() => {
          if (document.hidden || this.view !== 'room' || this.loading || !this.activeMatch) return;
          this._silentRefreshMatch(this.activeMatch.id);
        }, 5000);
      }
    }

    async _silentRefreshMatch(matchId) {
      try {
        const client = this.Supa.getClient();
        const { data, error } = await client
          .from('online_matches')
          .select('*')
          .eq('id', matchId)
          .single();
        if (error || !data) return;
        if (data.updated_at !== this.activeMatch.updated_at) {
          this.activeMatch = data;
          this.render();
          this._syncPoll();
        }
      } catch (_e) {
        // Ignore transient poll errors
      }
    }

    async _handleCreateMatch() {
      const displayName = (this.createForm.displayName || '').trim();
      if (!displayName) {
        this.errorMsg = 'Please enter your display name.';
        this.render();
        return;
      }
      this._saveDisplayName(displayName);
      this.loading = true;
      this.errorMsg = null;
      this.render();

      try {
        const client = this.Supa.getClient();
        const qMin = this.createForm.quarterLengthMin || 5;
        const qDur = qMin * 60;
        const initState = {
          quarter: 1,
          quarterDuration: qDur,
          clockSec: qDur,
          possession: 'home',
          firstHalfReceiver: 'home',
          homeScore: 0,
          awayScore: 0,
          homeTimeouts: 3,
          awayTimeouts: 3,
          yardLine: 25,
          down: 1,
          yardsToGo: 10,
          playNumber: 0,
          midDrive: false,
        };

        let created = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          const code = generateCode(6);
          const { data, error } = await client
            .from('online_matches')
            .insert({
              code,
              status: 'waiting',
              home_user_id: this.userId,
              home_name: displayName,
              home_team_id: this.createForm.teamId,
              settings: {
                difficulty: this.createForm.difficulty,
                quarterLengthMin: qMin,
                weather: { mode: 'off', mph: 0 },
              },
              game_state: initState,
              last_play: null,
              drive_summary: [],
            })
            .select()
            .single();
          if (!error && data) {
            created = data;
            break;
          }
          if (error && error.code !== '23505') throw error;
        }
        if (!created) throw new Error('Could not generate a unique match code.');
        await this._openMatchById(created.id);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
        this.loading = false;
        this.render();
      }
    }

    async _handleLookupMatchCode() {
      const code = (this.joinCode || '').trim().toUpperCase();
      if (code.length < 4) {
        this.errorMsg = 'Enter a valid 6-character match code.';
        this.render();
        return;
      }
      this.loading = true;
      this.errorMsg = null;
      this.joinPreview = null;
      this.render();

      try {
        const client = this.Supa.getClient();
        const { data, error } = await client
          .from('online_matches')
          .select('*')
          .eq('code', code)
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error(`No match found with code "${code}".`);

        // If already a player in this match, open directly
        if (data.home_user_id === this.userId || data.away_user_id === this.userId) {
          await this._openMatchById(data.id);
          return;
        }

        this.joinPreview = data;
        if (this.joinForm.teamId === data.home_team_id) {
          const alt = this.League.TEAMS.find((t) => t.id !== data.home_team_id);
          if (alt) this.joinForm.teamId = alt.id;
        }
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
      } finally {
        this.loading = false;
        this.render();
      }
    }

    async _handleJoinAsOpponent() {
      const m = this.joinPreview;
      if (!m || m.status !== 'waiting' || m.away_user_id) return;
      const displayName = (this.joinForm.displayName || '').trim();
      if (!displayName) {
        this.errorMsg = 'Please enter your display name.';
        this.render();
        return;
      }
      this._saveDisplayName(displayName);
      this.loading = true;
      this.errorMsg = null;
      this.render();

      try {
        const client = this.Supa.getClient();
        const { data, error } = await client
          .from('online_matches')
          .update({
            away_user_id: this.userId,
            away_name: displayName,
            away_team_id: this.joinForm.teamId,
            status: 'active',
          })
          .eq('id', m.id)
          .eq('status', 'waiting')
          .select()
          .single();
        if (error) throw error;
        this.joinPreview = null;
        this.activeMatch = data;
        this.view = 'room';
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
      } finally {
        this.loading = false;
        this.render();
        this._syncPoll();
      }
    }

    _handleJoinAsWatcher() {
      if (!this.joinPreview) return;
      const id = this.joinPreview.id;
      this.joinPreview = null;
      this._openMatchById(id);
    }

    _launchMyDrive() {
      const m = this.activeMatch;
      if (!m || m.status !== 'active' || !global.qbGame) return;
      const role = this._getMyRole(m);
      const gs = m.game_state || {};
      if (role !== gs.possession) return;

      this._stopTimers();

      const isHome = role === 'home';
      const myTeamId = isHome ? m.home_team_id : m.away_team_id;
      const oppTeamId = isHome ? m.away_team_id : m.home_team_id;
      const homeTeam = this.League.getTeam(m.home_team_id);
      const settings = m.settings || {};
      const qDur = gs.quarterDuration || (settings.quarterLengthMin || 5) * 60;

      const rosters = settings.rosters || null;
      const userOffMod =
        rosters && rosters[myTeamId] && rosters[oppTeamId]
          ? this.Engine.computeMatchupModifiers(rosters[myTeamId], rosters[oppTeamId])
          : null;
      const firstHalfSide = gs.firstHalfReceiver || 'home';
      const firstHalfForSnap =
        (isHome && firstHalfSide === 'home') || (!isHome && firstHalfSide === 'away')
          ? 'player'
          : 'cpu';

      const myTurnScoresKey = isHome ? 'homeTurnScores' : 'awayTurnScores';
      const myStatsKey = isHome ? 'homeStats' : 'awayStats';
      const myRunHistKey = isHome ? 'homeDownRunHistory' : 'awayDownRunHistory';

      // Start fresh drive summary if beginning a new possession
      let currentDriveLog = gs.midDrive && Array.isArray(m.drive_summary)
        ? m.drive_summary.slice(-14)
        : [];
      let playNum = gs.playNumber || 0;
      let latestLastPlay = m.last_play || null;
      let latestTurnScores = Array.isArray(gs[myTurnScoresKey]) ? gs[myTurnScoresKey].slice() : [];
      let latestStats = gs[myStatsKey] ? { ...gs[myStatsKey] } : {};
      let latestRunHist = gs[myRunHistKey] || { 1: [], 2: [], 3: [], 4: [] };

      const compactTurnScores = (arr) =>
        (Array.isArray(arr) ? arr : []).slice(-120).map((t) => ({
          type: t.type,
          yards: Math.round(t.yards || 0),
          isTouchdown: Boolean(t.isTouchdown),
          isScramble: Boolean(t.isScramble),
        }));

      const snap = {
        difficulty: settings.difficulty || 'easy',
        weatherMode: (settings.weather && settings.weather.mode) || 'off',
        routeLinesMode: global.qbGame.selectedRouteLines || 'always',
        coverageColorsMode: global.qbGame.selectedCoverageColors || 'on',
        superDefender: global.qbGame.selectedSuperDef || 'off',
        runMode: 'experimental',
        downRunHistory: gs[myRunHistKey] || { 1: [], 2: [], 3: [], 4: [] },
        wind: settings.weather && settings.weather.mode && settings.weather.mode !== 'off'
          ? { mode: settings.weather.mode, angle: 0, baseMph: settings.weather.mph || 8, mph: settings.weather.mph || 8, ax: 0, ay: 0 }
          : { mode: 'off', angle: 0, baseMph: 0, mph: 0, ax: 0, ay: 0 },
        yardLine: gs.yardLine ?? 25,
        down: gs.down ?? 1,
        yardsToGo: gs.yardsToGo ?? 10,
        qbX: global.QBConfig.DEFAULT_QB.x,
        turn: 1,
        audiblesRemaining: 2,
        turnScores: Array.isArray(gs[myTurnScoresKey]) ? gs[myTurnScoresKey].slice() : [],
        quarter: gs.quarter || 1,
        quarterDuration: qDur,
        clockSec: gs.clockSec != null ? gs.clockSec : qDur,
        clockRunning: false,
        twoMinWarningDone: Boolean(gs.twoMinWarningDone),
        playerScore: isHome ? gs.homeScore || 0 : gs.awayScore || 0,
        cpuScore: isHome ? gs.awayScore || 0 : gs.homeScore || 0,
        playerTimeouts: isHome ? (gs.homeTimeouts ?? 3) : (gs.awayTimeouts ?? 3),
        cpuTimeouts: isHome ? (gs.awayTimeouts ?? 3) : (gs.homeTimeouts ?? 3),
        firstHalfReceiver: firstHalfForSnap,
        possession: 'player',
        isTwoPtAttempt: false,
        awaitingAction: null,
        cpuStartYard: 25,
        ot: {
          active: (gs.quarter || 1) >= 5,
          playerPossessed: false,
          cpuPossessed: false,
          playerFirstScore: 0,
          cpuFirstScore: 0,
        },
        stats: gs[myStatsKey] ? { ...gs[myStatsKey] } : {},
      };

      const isPlayoffMatch = Boolean(settings.isPlayoff);
      const isSuperbOwlMatch = Boolean(settings.isSuperbOwl);
      const theme = isSuperbOwlMatch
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

      let pendingSyncPromise = Promise.resolve();
      let possessionEnding = false;

      const syncPlayToSupabase = (lastPlay, liveSnap) => {
        playNum += 1;
        const offenseName = isHome ? m.home_name : m.away_name;
        const enrichedLastPlay = {
          ...lastPlay,
          playNumber: playNum,
          offenseSide: role,
          offenseName,
          offenseTeamId: myTeamId,
        };
        latestLastPlay = enrichedLastPlay;
        currentDriveLog.push({
          num: playNum,
          offenseSide: role,
          downDist: lastPlay.downDist || '',
          startYardLine: lastPlay.startYardLine,
          endYardLine: lastPlay.endYardLine,
          spot: formatSpot(lastPlay.startYardLine, false),
          label: formatPlayDescription(enrichedLastPlay, null),
          play: {
            offenseName,
            offenseSide: role,
            type: lastPlay.type,
            yards: lastPlay.yards || 0,
            yacYards: lastPlay.yacYards || 0,
            good: lastPlay.good,
            kickYards: lastPlay.kickYards,
            touchback: lastPlay.touchback,
            isTouchdown: lastPlay.isTouchdown,
            startYardLine: lastPlay.startYardLine,
            endYardLine: lastPlay.endYardLine,
            label: lastPlay.label,
          },
          yards: lastPlay.yards || 0,
          clock: `Q${lastPlay.quarter || 1} ${formatClock(lastPlay.clockSec)}`,
        });
        if (currentDriveLog.length > 15) {
          currentDriveLog = currentDriveLog.slice(-15);
        }

        latestTurnScores = compactTurnScores(liveSnap.turnScores);
        if (liveSnap.stats) latestStats = { ...liveSnap.stats };
        if (liveSnap.downRunHistory) latestRunHist = liveSnap.downRunHistory;

        const nextGs = {
          ...gs,
          quarter: liveSnap.quarter,
          quarterDuration: qDur,
          clockSec: Math.max(0, Math.round(liveSnap.clockSec)),
          twoMinWarningDone: Boolean(liveSnap.twoMinWarningDone),
          possession: role,
          firstHalfReceiver: firstHalfSide,
          homeScore: isHome ? liveSnap.playerScore : liveSnap.cpuScore,
          awayScore: isHome ? liveSnap.cpuScore : liveSnap.playerScore,
          homeTimeouts: isHome ? liveSnap.playerTimeouts : liveSnap.cpuTimeouts,
          awayTimeouts: isHome ? liveSnap.cpuTimeouts : liveSnap.playerTimeouts,
          yardLine: Math.round(liveSnap.yardLine || 25),
          down: liveSnap.down || 1,
          yardsToGo: liveSnap.yardsToGo || 10,
          playNumber: playNum,
          midDrive: true,
          [myTurnScoresKey]: latestTurnScores,
          [myStatsKey]: latestStats,
          [myRunHistKey]: latestRunHist,
        };

        // On a punt, possession hands off immediately in the same tick; skip the mid-drive
        // write so it can never race and overwrite possession back to this side on 4th down.
        if (possessionEnding || lastPlay.type === 'PUNT') {
          return;
        }

        const client = this.Supa.getClient();
        pendingSyncPromise = pendingSyncPromise
          .then(async () => {
            if (possessionEnding) return;
            await client
              .from('online_matches')
              .update({
                game_state: nextGs,
                last_play: enrichedLastPlay,
                drive_summary: currentDriveLog,
              })
              .eq('id', m.id);
          })
          .catch(() => {});

        // Keep linked Online League game row synced live for Look-In & League Progress
        if (m.league_game_id) {
          client
            .from('league_games')
            .update({
              status: 'in_progress',
              home_score: nextGs.homeScore,
              away_score: nextGs.awayScore,
              box_score: {
                live: {
                  quarter: nextGs.quarter || 1,
                  clockSec: nextGs.clockSec,
                  down: nextGs.down || 1,
                  yardsToGo: nextGs.yardsToGo || 10,
                  yardLine: nextGs.yardLine || 25,
                  homeScore: nextGs.homeScore,
                  awayScore: nextGs.awayScore,
                  offenseTeamId: myTeamId,
                  offenseName,
                },
              },
            })
            .eq('id', m.league_game_id)
            .neq('status', 'final')
            .then(() => {})
            .catch(() => {});
        }
      };

      const finishPossession = async ({ nextStartYard, snapshot, forceFinal = false }) => {
        possessionEnding = true;
        if (this.overlayEl) this.overlayEl.classList.remove('hidden');
        const menuEl = document.getElementById('menu-overlay');
        if (menuEl) menuEl.classList.add('hidden');

        this.view = 'room';
        this.loading = true;
        this.statusMsg = forceFinal ? 'Saving final score...' : 'Handing possession to opponent...';
        this.render();

        try {
          // Wait for any in-flight mid-drive play sync to finish BEFORE writing the possession change
          await pendingSyncPromise;
          const nextPoss = isHome ? 'away' : 'home';
          const homeScore = isHome ? snapshot.playerScore : snapshot.cpuScore;
          const awayScore = isHome ? snapshot.cpuScore : snapshot.playerScore;
          const isFinal =
            forceFinal || (snapshot.quarter >= 4 && snapshot.clockSec <= 0 && homeScore !== awayScore);

          const nextGs = {
            ...gs,
            quarter: snapshot.quarter,
            quarterDuration: qDur,
            clockSec: Math.max(0, Math.round(snapshot.clockSec)),
            twoMinWarningDone: Boolean(snapshot.twoMinWarningDone),
            possession: nextPoss,
            firstHalfReceiver: firstHalfSide,
            homeScore,
            awayScore,
            homeTimeouts: isHome ? snapshot.playerTimeouts : snapshot.cpuTimeouts,
            awayTimeouts: isHome ? snapshot.cpuTimeouts : snapshot.playerTimeouts,
            yardLine: nextStartYard || 25,
            down: 1,
            yardsToGo: 10,
            playNumber: playNum,
            midDrive: false,
            [myTurnScoresKey]: snapshot.turnScores
              ? compactTurnScores(snapshot.turnScores)
              : latestTurnScores,
            [myStatsKey]: snapshot.stats ? { ...snapshot.stats } : latestStats,
            [myRunHistKey]: snapshot.downRunHistory || latestRunHist,
          };

          const client = this.Supa.getClient();
          const { data, error } = await client
            .from('online_matches')
            .update({
              status: isFinal ? 'final' : 'active',
              game_state: nextGs,
              last_play: latestLastPlay,
              drive_summary: currentDriveLog,
            })
            .eq('id', m.id)
            .select()
            .single();
          if (error) throw error;

          // Sync linked Online League H2H game back to league_games (both live and final!)
          if (m.league_game_id) {
            if (isFinal) {
              const isPassAtt = (t) =>
                t === 'COMPLETE' ||
                t === 'INCOMPLETE' ||
                t === 'INTERCEPTION' ||
                t === 'KNOCKDOWN' ||
                t === 'LASER_DESTROYED';
              const buildSideBox = (myTurns, mySt, oppTurns, oppSt, oppPts) => {
                const turns = Array.isArray(myTurns) ? myTurns : [];
                const oTurns = Array.isArray(oppTurns) ? oppTurns : [];
                const st = mySt && typeof mySt === 'object' ? mySt : {};
                const oSt = oppSt && typeof oppSt === 'object' ? oppSt : {};
                const passAttempts = turns.filter((t) => isPassAtt(t.type));
                const completions = passAttempts.filter((t) => t.type === 'COMPLETE');
                const ints = turns.filter((t) => t.type === 'INTERCEPTION').length;
                const fumbles = turns.filter((t) => t.type === 'FUMBLE');
                const qbFumbles = fumbles.filter((t) => t.isScramble).length;
                const rbFumbles = fumbles.length - qbFumbles;

                const oppInts = oTurns.filter((t) => t.type === 'INTERCEPTION').length;
                const oppFumbles = oTurns.filter((t) => t.type === 'FUMBLE').length;
                const oppSacks = oTurns.filter((t) => t.type === 'SACK').length;
                const oppRushYds =
                  oSt.playerRushYards != null
                    ? oSt.playerRushYards
                    : (oSt.playerQbRushYards || 0) + (oSt.playerRbYards || 0);
                const oppTotalYds = (oSt.playerPassYards || 0) + oppRushYds;

                return {
                  qbComp: completions.length,
                  qbAtt: passAttempts.length,
                  qbPassYards: st.playerPassYards || 0,
                  qbPassTds: st.playerPassTds || 0,
                  qbInts: ints,
                  qbRushAtt: st.playerQbRushAtt || 0,
                  qbRushYards: st.playerQbRushYards || 0,
                  qbRushTds: st.playerQbRushTds || 0,
                  qbFumbles,
                  rbAtt: st.playerRbAtt || 0,
                  rbYards: st.playerRbYards || 0,
                  rbTds: st.playerRbTds || 0,
                  rbFumbles,
                  recCatches: completions.length,
                  recYards: st.playerPassYards || 0,
                  recYac: st.playerRecYac || 0,
                  recTds: st.playerPassTds || 0,
                  recFumbles: 0,
                  defTurnovers: oppInts + oppFumbles,
                  defYardsAllowed: oppTotalYds,
                  defPointsAllowed: oppPts || 0,
                  defSacks: oppSacks,
                  fgMade: st.playerFgMade || 0,
                  fgAtt: st.playerFgAtt || 0,
                  patMade: st.playerPatMade || 0,
                  patAtt: st.playerPatAtt || 0,
                  punts: st.playerPunts || 0,
                  puntYards: st.playerPuntYards || 0,
                };
              };

              const homeBox = buildSideBox(
                nextGs.homeTurnScores,
                nextGs.homeStats,
                nextGs.awayTurnScores,
                nextGs.awayStats,
                awayScore
              );
              const awayBox = buildSideBox(
                nextGs.awayTurnScores,
                nextGs.awayStats,
                nextGs.homeTurnScores,
                nextGs.homeStats,
                homeScore
              );

              await client
                .from('league_games')
                .update({
                  home_score: homeScore,
                  away_score: awayScore,
                  status: 'final',
                  home_submitted_by: m.home_user_id,
                  away_submitted_by: m.away_user_id,
                  box_score: {
                    home: homeBox,
                    away: awayBox,
                  },
                })
                .eq('id', m.league_game_id);
            } else {
              client
                .from('league_games')
                .update({
                  status: 'in_progress',
                  home_score: homeScore,
                  away_score: awayScore,
                  box_score: {
                    live: {
                      quarter: nextGs.quarter || 1,
                      clockSec: nextGs.clockSec,
                      down: 1,
                      yardsToGo: 10,
                      yardLine: nextGs.yardLine || 25,
                      homeScore,
                      awayScore,
                    },
                  },
                })
                .eq('id', m.league_game_id)
                .neq('status', 'final')
                .then(() => {})
                .catch(() => {});
            }
          }

          this.activeMatch = data;
          if (isFinal) {
            this.roomTab = 'stats';
          }
          this._setStatus(isFinal ? 'Match complete! Final score saved.' : null);
        } catch (err) {
          this.errorMsg = this._friendlyError(err);
          this.statusMsg = null;
        } finally {
          this.loading = false;
          this.render();
          this._syncPoll();
        }
      };

      this.overlayEl.classList.add('hidden');

      const onlineCtx = {
        quarterDuration: qDur,
        isPlayoff: isPlayoffMatch,
        isSuperbOwl: isSuperbOwlMatch,
        isUserHome: isHome,
        isNeutralSite: isSuperbOwlMatch,
        difficulty: settings.difficulty || 'easy',
        weather: settings.weather || { mode: 'off', mph: 0 },
        userOffMod,
        theme,
        onPlayComplete: (lastPlay, liveSnap) => {
          syncPlayToSupabase(lastPlay, liveSnap);
        },
        onPossessionEnd: ({ nextStartYard, snapshot }) => {
          finishPossession({ nextStartYard, snapshot, forceFinal: false });
        },
        onSaveProgress: () => {},
        onAbort: () => {
          // Pausing mid-drive returns cleanly to the room; latest play state is already saved in Supabase!
          if (this.overlayEl) this.overlayEl.classList.remove('hidden');
          const menuEl = document.getElementById('menu-overlay');
          if (menuEl) menuEl.classList.add('hidden');
          this._openMatchById(m.id);
        },
        onComplete: (res) => {
          const fSnap = {
            quarter: 4,
            clockSec: 0,
            playerScore: res.userScore,
            cpuScore: res.oppScore,
            playerTimeouts: 0,
            cpuTimeouts: 0,
            twoMinWarningDone: true,
          };
          finishPossession({ nextStartYard: 25, snapshot: fSnap, forceFinal: true });
        },
      };

      global.qbGame.startOnlineDrive(onlineCtx, snap);
    }

    // =========================================================================
    // LAST-PLAY ANIMATED MINI-FIELD REPLAY (Canvas)
    // =========================================================================
    _playLastPlayReplay(play, viewerRole = null) {
      if (!play) return;
      const canvas = this.rootEl && this.rootEl.querySelector('#online-replay-canvas');
      if (!canvas) return;
      if (this.replayRaf) {
        cancelAnimationFrame(this.replayRaf);
        this.replayRaf = null;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 340;
      const cssH = canvas.clientHeight || 220;
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const fieldW = 53.33;
      const startYd = play.startYardLine || 25;
      const goalY = 100 - startYd;
      const isKick = play.type === 'FG' || play.type === 'XP';
      const minY = -8;
      const maxY = isKick ? 32 : Math.max(28, (play.yards || 0) + 14, (play.yardsToGo || 0) + 6);
      const toX = (wx) => 16 + (wx / fieldW) * (cssW - 32);
      const toY = (wy) => cssH - 16 - ((wy - minY) / (maxY - minY)) * (cssH - 32);

      const isPass = Array.isArray(play.ballPath) && play.ballPath.length > 1;
      const isRun = !isPass && Array.isArray(play.runPath) && play.runPath.length > 1;
      const path = isPass ? play.ballPath : isRun ? play.runPath : [];
      const hasYac = Boolean(
        isPass &&
          play.type === 'COMPLETE' &&
          play.yacYards > 0 &&
          play.impactPoint &&
          path.length > 1
      );
      const durationMs = 2000;
      const startTime = performance.now();

      const drawFrame = (now) => {
        const t = Math.min(1, (now - startTime) / durationMs);

        // Background turf
        ctx.fillStyle = '#07110a';
        ctx.fillRect(0, 0, cssW, cssH);

        // End Zone shading when in red zone or on FG/XP
        const ezStartY = isKick ? 18 : goalY;
        if (ezStartY <= maxY) {
          const ezTop = 12;
          const ezBot = Math.max(ezTop, toY(ezStartY));
          ctx.fillStyle = 'rgba(34, 197, 94, 0.14)';
          ctx.fillRect(16, ezTop, cssW - 32, ezBot - ezTop);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(16, ezBot);
          ctx.lineTo(cssW - 16, ezBot);
          ctx.stroke();

          if (ezBot - ezTop > 22) {
            ctx.font = '900 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.fillText('END ZONE', cssW / 2, (ezTop + ezBot) / 2);
          }
        }

        // Yard lines every 5 yds + sideline yard numbers every 10 yds
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1;
        ctx.font = '800 9px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        for (let yd = 0; yd <= maxY; yd += 5) {
          const py = toY(yd);
          ctx.beginPath();
          ctx.moveTo(16, py);
          ctx.lineTo(cssW - 16, py);
          ctx.stroke();

          const absYd = Math.round(startYd + yd);
          if (absYd > 0 && absYd < 100 && absYd % 10 === 0 && py > 38 && py < cssH - 18) {
            const labelNum = absYd > 50 ? 100 - absYd : absYd;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
            ctx.fillText(String(labelNum), 20, py - 6);
          }
        }

        // Yellow 1st-down line (when not a kick or goal-to-go)
        if (!isKick && play.yardsToGo > 0 && startYd + play.yardsToGo < 100 && play.yardsToGo <= maxY) {
          const fdY = toY(play.yardsToGo);
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(16, fdY);
          ctx.lineTo(cssW - 16, fdY);
          ctx.stroke();
        }

        // Line of scrimmage (blue)
        const losY = toY(0);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(16, losY);
        ctx.lineTo(cssW - 16, losY);
        ctx.stroke();

        // Sidelines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(16, 12, cssW - 32, cssH - 24);

        // FG / XP Upright Kick Animation
        if (isKick) {
          const postY = toY(27);
          const postL = toX(fieldW / 2 - 4.2);
          const postR = toX(fieldW / 2 + 4.2);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(postL, postY - 12);
          ctx.lineTo(postL, postY);
          ctx.lineTo(postR, postY);
          ctx.lineTo(postR, postY - 12);
          ctx.stroke();

          const startX = toX(fieldW / 2);
          const startY = toY(-5);
          const endX = play.good ? toX(fieldW / 2) : toX(fieldW / 2 + 9.5);
          const endY = toY(29);
          const curX = startX + (endX - startX) * t;
          const curY = startY + (endY - startY) * t;
          const arcLift = Math.sin(t * Math.PI) * 26;

          ctx.strokeStyle = play.good ? '#22c55e' : '#ef4444';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.lineTo(curX, curY);
          ctx.stroke();

          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(curX, curY - arcLift, 5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Defenders (X)
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.75)';
          ctx.lineWidth = 2;
          for (const d of play.defenders || []) {
            const dx = toX(d.x);
            const dy = toY(d.y);
            ctx.beginPath();
            ctx.moveTo(dx - 4, dy - 4);
            ctx.lineTo(dx + 4, dy + 4);
            ctx.moveTo(dx + 4, dy - 4);
            ctx.lineTo(dx - 4, dy + 4);
            ctx.stroke();
          }

          // Receivers (O)
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1.8;
          for (const w of play.receivers || []) {
            ctx.beginPath();
            ctx.arc(toX(w.x), toY(w.y), 4.5, 0, Math.PI * 2);
            ctx.stroke();
          }

          // QB
          if (play.qb) {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(toX(play.qb.x), toY(play.qb.y), 5, 0, Math.PI * 2);
            ctx.fill();
          }

          // Animated path (pass arc + optional YAC extension, or run trail)
          if (path.length > 1) {
            const passEndT = hasYac ? 0.68 : 1.0;
            const passFrac = Math.min(1, t / passEndT);
            const maxIdx = Math.max(1, Math.floor(passFrac * (path.length - 1)));
            ctx.strokeStyle = isPass ? '#fde047' : '#22c55e';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            for (let i = 0; i <= maxIdx; i++) {
              const px = toX(path[i].x);
              const py = toY(path[i].y);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();

            if (hasYac && t > passEndT) {
              const yacFrac = Math.min(1, (t - passEndT) / (1 - passEndT));
              const catchPt = path[path.length - 1];
              const cx0 = toX(catchPt.x);
              const cy0 = toY(catchPt.y);
              const ix = toX(play.impactPoint.x);
              const iy = toY(play.impactPoint.y);
              const curX = cx0 + (ix - cx0) * yacFrac;
              const curY = cy0 + (iy - cy0) * yacFrac;

              ctx.strokeStyle = '#22c55e';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(cx0, cy0);
              ctx.lineTo(curX, curY);
              ctx.stroke();

              ctx.fillStyle = '#4ade80';
              ctx.beginPath();
              ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
              ctx.fill();
            } else {
              const tip = path[maxIdx];
              const tx = toX(tip.x);
              const ty = toY(tip.y);
              const lift = isPass ? (tip.z || 0) * 0.7 : 0;
              if (isPass) {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
                ctx.beginPath();
                ctx.arc(tx, ty + 2, 4, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.fillStyle = isPass ? '#fde047' : '#4ade80';
              ctx.beginPath();
              ctx.arc(tx, ty - lift, isPass ? 4.5 : 5.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Impact ring near end of animation
          if (t >= 0.85 && play.impactPoint) {
            const ix = toX(play.impactPoint.x);
            const iy = toY(play.impactPoint.y);
            const ringR = 6 + ((t - 0.85) / 0.15) * 14;
            ctx.strokeStyle =
              play.type === 'INTERCEPTION' || play.type === 'FUMBLE' || play.type === 'SACK'
                ? '#ef4444'
                : '#22c55e';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(ix, iy, ringR, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // Color-coded overlay play result label
        const isNegativePlay =
          play.type === 'INTERCEPTION' ||
          play.type === 'FUMBLE' ||
          play.type === 'SACK' ||
          (play.type === 'FG' && !play.good) ||
          (play.type === 'XP' && !play.good) ||
          (play.type === 'TWO_PT' && !play.good);
        const isBigPositive =
          Boolean(play.isTouchdown) ||
          (play.type === 'FG' && play.good) ||
          (play.type === 'XP' && play.good) ||
          (play.type === 'TWO_PT' && play.good) ||
          (play.yards >= 15 && (play.type === 'COMPLETE' || play.type === 'RUN'));
        ctx.fillStyle = isNegativePlay
          ? 'rgba(127, 29, 29, 0.88)'
          : isBigPositive
          ? 'rgba(20, 83, 45, 0.88)'
          : 'rgba(0, 0, 0, 0.78)';
        ctx.fillRect(16, 12, cssW - 32, 22);
        ctx.font = '800 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isNegativePlay ? '#fecaca' : isBigPositive ? '#bbf7d0' : '#ffffff';
        ctx.fillText(
          formatPlayDescription(play, viewerRole),
          cssW / 2,
          23,
          cssW - 44
        );

        if (t < 1) {
          this.replayRaf = requestAnimationFrame(drawFrame);
        } else {
          this.replayRaf = null;
        }
      };

      this.replayRaf = requestAnimationFrame(drawFrame);
    }

    // =========================================================================
    // RENDERING
    // =========================================================================
    render() {
      if (!this.rootEl) return;
      if (this.view === 'home') this._renderHome();
      else if (this.view === 'create') this._renderCreate();
      else if (this.view === 'join') this._renderJoin();
      else if (this.view === 'room') this._renderRoom();
    }

    _bannerHtml() {
      let html = '';
      if (this.errorMsg) html += `<div class="online-alert error">${escapeHtml(this.errorMsg)}</div>`;
      if (this.statusMsg) html += `<div class="online-alert info">${escapeHtml(this.statusMsg)}</div>`;
      if (this.loading) html += `<div class="online-alert loading">Syncing match with Supabase...</div>`;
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
        await this._loadMyMatches();
        this._setStatus(`Renamed online user to "${clean}" across all matches & leagues!`);
      } catch (err) {
        this.errorMsg = this._friendlyError(err);
      } finally {
        this.loading = false;
        this.render();
      }
    }

    _renderHome() {
      const hidden = this._loadHiddenMatches();
      const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
      const archivedMatches = this.allLoadedMatches.filter((m) => {
        if (!hidden.has(m.id)) return false;
        const ts = Date.parse(m.updated_at || m.created_at || '');
        return Number.isFinite(ts) && ts >= cutoffMs;
      });

      const isArchivedTab = this.homeTab === 'archived';
      const sourceList = isArchivedTab ? archivedMatches : this.myMatches;

      // Priority sort: YOUR DRIVE first, then active/waiting, then final
      const sortedMatches = sourceList.slice().sort((a, b) => {
        const rank = (m) => {
          const r = this._getMyRole(m);
          const gs = m.game_state || {};
          if (m.status === 'active' && gs.possession === r) return 0;
          if (m.status === 'active') return 1;
          if (m.status === 'waiting') return 2;
          return 3;
        };
        return rank(a) - rank(b);
      });

      const listHtml =
        sortedMatches.length === 0
          ? `<div class="season-slot-empty">${
              isArchivedTab
                ? 'No archived games active within the last 24 hours.'
                : 'No online 1v1 matches yet. Create a match to get a code, or enter a friend\'s code to play or watch!'
            }</div>`
          : sortedMatches
              .map((m) => {
                const role = this._getMyRole(m);
                const gs = m.game_state || {};
                const homeT = this.League.getTeam(m.home_team_id);
                const awayT = m.away_team_id ? this.League.getTeam(m.away_team_id) : null;
                const isMyTurn = m.status === 'active' && gs.possession === role;
                const isConfirming = this.confirmDeleteMatchId === m.id;
                const badge =
                  m.status === 'waiting'
                    ? '<span class="season-pill">WAITING FOR P2</span>'
                    : m.status === 'final'
                    ? '<span class="season-pill gold">FINAL</span>'
                    : isMyTurn
                    ? '<span class="season-pill green">YOUR DRIVE!</span>'
                    : '<span class="season-pill">OPPONENT TURN</span>';

                let secondaryBtns = '';
                if (!isArchivedTab) {
                  secondaryBtns = `<button class="season-btn" data-om-action="archive-match" data-match-id="${m.id}">ARCHIVE</button>`;
                } else {
                  const isHost = m.home_user_id === this.userId;
                  const delBtn = isHost
                    ? isConfirming
                      ? `<button class="season-btn danger" data-om-action="confirm-delete-match" data-match-id="${m.id}">CONFIRM DELETE</button>
                         <button class="season-btn" data-om-action="cancel-delete-match">CANCEL</button>`
                      : `<button class="season-btn danger-outline" data-om-action="ask-delete-match" data-match-id="${m.id}">DELETE</button>`
                    : '';
                  secondaryBtns = `
                    <button class="season-btn" data-om-action="restore-match" data-match-id="${m.id}">RESTORE</button>
                    ${delBtn}
                  `;
                }

                return `
                  <div class="season-slot-card ${isMyTurn && !isArchivedTab ? 'online-my-turn-card' : ''}">
                    <div class="season-slot-head">
                      <span class="season-slot-num">CODE: ${escapeHtml(m.code)} • Q${gs.quarter || 1} ${formatClock(gs.clockSec)}</span>
                      ${badge}
                    </div>
                    <div class="season-slot-active">
                      <div class="season-slot-logo">${this.League.getTeamLogoSvg(homeT.id, 40)}</div>
                      <div class="season-slot-meta">
                        <div class="season-slot-team">${escapeHtml(m.home_name)} (${homeT.abbr}) ${gs.homeScore || 0} – ${gs.awayScore || 0} ${awayT ? `${escapeHtml(m.away_name)} (${awayT.abbr})` : 'OPEN SLOT'}</div>
                        <div class="season-slot-sub">${m.league_game_id ? 'LEAGUE H2H MATCH • ' : ''}Async 1v1 • Pause anytime</div>
                      </div>
                    </div>
                    <div class="season-slot-actions">
                      <button class="season-btn primary" data-om-action="open-match" data-match-id="${m.id}">OPEN MATCH ROOM</button>
                      ${secondaryBtns}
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
            <input id="om-profile-name" class="online-input online-profile-input" type="text" maxlength="24" value="${escapeHtml(this._loadDisplayName())}" placeholder="Set your display name" />
            <button class="season-btn primary" data-om-action="save-profile-name" ${this.loading ? 'disabled' : ''}>SAVE</button>
            <button class="season-btn" data-om-action="toggle-profile-edit">CANCEL</button>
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
            <button class="online-profile-pill" data-om-action="toggle-profile-edit" title="Rename online user">👤 ${escapeHtml(curName)} ✎</button>
            <button class="hud-btn" data-om-action="refresh-home">REFRESH</button>
            <button class="hud-btn menu-back-btn" data-om-action="back-menu">← HOME</button>
          </div>
        </div>
        <div class="online-hub-switcher" role="tablist" aria-label="Online Mode">
          <button type="button" class="online-hub-tab active" role="tab" aria-selected="true">⚡ 1V1 MATCHES</button>
          <button type="button" class="online-hub-tab" data-om-action="switch-leagues" role="tab" aria-selected="false">🌐 SHARED LEAGUES</button>
        </div>
        ${profileEditorHtml}
        ${this._bannerHtml()}
        <p class="season-intro">Play the same game asynchronously — pause anytime between drives, replay your opponent's last play, or share the code with watchers!</p>
        <div class="online-action-bar">
          <button class="season-btn primary" data-om-action="go-create" ${this.loading ? 'disabled' : ''}>+ CREATE 1v1 MATCH</button>
          <button class="season-btn" data-om-action="go-join" ${this.loading ? 'disabled' : ''}>JOIN OR WATCH BY CODE</button>
        </div>
        <div class="season-tabs" style="margin-bottom:10px;">
          <button class="season-tab ${!isArchivedTab ? 'active' : ''}" data-om-hometab="active">ACTIVE (${this.myMatches.length})</button>
          <button class="season-tab ${isArchivedTab ? 'active' : ''}" data-om-hometab="archived">ARCHIVED 24H (${archivedMatches.length})</button>
        </div>
        <div class="season-slot-list">${listHtml}</div>
      `;

      this.rootEl.querySelectorAll('[data-om-hometab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.homeTab = btn.dataset.omHometab;
          this.confirmDeleteMatchId = null;
          this.render();
        });
      });

      this.rootEl.querySelectorAll('[data-om-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.omAction;
          if (act === 'back-menu') this.closeToMenu();
          else if (act === 'switch-leagues') {
            this._stopTimers();
            const seasonUi = global.QBSeasonUI || global.qbSeasonUI;
            if (seasonUi && typeof seasonUi.openOnlineLeagues === 'function') {
              seasonUi.openOnlineLeagues();
            }
          } else if (act === 'refresh-home') this.open(this.onReturnCallback);
          else if (act === 'toggle-profile-edit') {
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
          } else if (act === 'open-match') {
            this._openMatchById(btn.dataset.matchId);
          } else if (act === 'save-profile-name') {
            const inp = this.rootEl.querySelector('#om-profile-name');
            this._handleRenameUser(inp ? inp.value : '');
          } else if (act === 'archive-match') {
            this._handleArchiveMatch(btn.dataset.matchId);
          } else if (act === 'restore-match') {
            this._handleRestoreMatch(btn.dataset.matchId);
          } else if (act === 'ask-delete-match') {
            this.confirmDeleteMatchId = btn.dataset.matchId;
            this.render();
          } else if (act === 'cancel-delete-match') {
            this.confirmDeleteMatchId = null;
            this.render();
          } else if (act === 'confirm-delete-match') {
            this._handleDeleteMatchPermanently(btn.dataset.matchId);
          }
        });
      });
    }

    _renderTeamGrid(selectedId, disabledId = null) {
      return `
        <div class="online-team-grid">
          ${this.League.TEAMS.map((t) => {
            const dis = t.id === disabledId;
            const act = t.id === selectedId && !dis;
            return `
              <button type="button" class="online-team-btn ${act ? 'active' : ''} ${dis ? 'taken' : ''}" style="border-left:3px solid ${t.primary};" data-om-team="${t.id}" ${dis ? 'disabled' : ''}>
                <span class="online-team-logo">${this.League.getTeamLogoSvg(t.id, 26)}</span>
                <span class="online-team-name">${escapeHtml(t.city)} ${escapeHtml(t.name)}</span>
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
            <div class="season-kicker">ASYNC 1v1 MATCH</div>
            <h2 class="season-heading">CREATE ONLINE MATCH</h2>
          </div>
          <button class="hud-btn menu-back-btn" data-om-action="back-home">← BACK</button>
        </div>
        ${this._bannerHtml()}
        <div class="online-form-grid">
          <label class="online-field">
            <span>YOUR DISPLAY NAME</span>
            <input id="om-disp-name" class="online-input" type="text" maxlength="24" value="${escapeHtml(f.displayName)}" placeholder="e.g. Dave" />
          </label>
          <label class="online-field">
            <span>DIFFICULTY</span>
            <select id="om-diff" class="online-input">
              <option value="easy" ${f.difficulty === 'easy' ? 'selected' : ''}>EASY</option>
              <option value="medium" ${f.difficulty === 'medium' ? 'selected' : ''}>MEDIUM</option>
              <option value="hard" ${f.difficulty === 'hard' ? 'selected' : ''}>HARD</option>
            </select>
          </label>
          <label class="online-field">
            <span>QUARTER LENGTH</span>
            <select id="om-qtr" class="online-input">
              <option value="5" ${f.quarterLengthMin === 5 ? 'selected' : ''}>5 MIN</option>
              <option value="10" ${f.quarterLengthMin === 10 ? 'selected' : ''}>10 MIN</option>
              <option value="15" ${f.quarterLengthMin === 15 ? 'selected' : ''}>15 MIN</option>
            </select>
          </label>
        </div>
        <div class="online-subhead">PICK YOUR TEAM</div>
        ${this._renderTeamGrid(f.teamId)}
        <div class="season-slot-actions" style="margin-top:12px;">
          <button class="season-btn primary" data-om-action="submit-create" ${this.loading ? 'disabled' : ''}>CREATE MATCH &amp; GET CODE</button>
        </div>
      `;

      const nameEl = this.rootEl.querySelector('#om-disp-name');
      const diffEl = this.rootEl.querySelector('#om-diff');
      const qtrEl = this.rootEl.querySelector('#om-qtr');
      if (nameEl) nameEl.addEventListener('input', () => { this.createForm.displayName = nameEl.value; });
      if (diffEl) diffEl.addEventListener('change', () => { this.createForm.difficulty = diffEl.value; });
      if (qtrEl) qtrEl.addEventListener('change', () => { this.createForm.quarterLengthMin = Number(qtrEl.value) || 5; });

      this.rootEl.querySelectorAll('[data-om-team]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.createForm.teamId = btn.dataset.omTeam;
          this.render();
        });
      });
      this.rootEl.querySelectorAll('[data-om-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (btn.dataset.omAction === 'back-home') {
            this.view = 'home';
            this.render();
          } else if (btn.dataset.omAction === 'submit-create') {
            this._handleCreateMatch();
          }
        });
      });
    }

    _renderJoin() {
      const p = this.joinPreview;
      let previewHtml = '';
      if (p) {
        const homeT = this.League.getTeam(p.home_team_id);
        const canJoinPlay = p.status === 'waiting' && !p.away_user_id;
        previewHtml = `
          <div class="online-preview-box">
            <div class="online-preview-title">MATCH ${escapeHtml(p.code)} • HOST: ${escapeHtml(p.home_name)} (${homeT.abbr})</div>
            <div class="online-preview-sub">Status: ${p.status.toUpperCase()} • ${(p.settings && p.settings.difficulty ? p.settings.difficulty.toUpperCase() : 'EASY')} • ${(p.settings && p.settings.quarterLengthMin) || 5}m QTR</div>
          </div>
          ${
            canJoinPlay
              ? `
                <div class="online-form-grid" style="margin-top:10px;">
                  <label class="online-field">
                    <span>YOUR DISPLAY NAME</span>
                    <input id="om-join-name" class="online-input" type="text" maxlength="24" value="${escapeHtml(this.joinForm.displayName)}" placeholder="e.g. Alex" />
                  </label>
                </div>
                <div class="online-subhead">PICK YOUR TEAM TO PLAY AS PLAYER 2</div>
                ${this._renderTeamGrid(this.joinForm.teamId, p.home_team_id)}
                <div class="season-slot-actions" style="margin-top:12px;">
                  <button class="season-btn primary" data-om-action="join-play" ${this.loading ? 'disabled' : ''}>JOIN AS PLAYER 2</button>
                  <button class="season-btn" data-om-action="join-watch">👁 WATCH AS SPECTATOR</button>
                </div>
              `
              : `
                <div class="season-slot-actions" style="margin-top:12px;">
                  <button class="season-btn primary" data-om-action="join-watch">👁 WATCH MATCH (SPECTATOR)</button>
                </div>
              `
          }
        `;
      }

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">ASYNC 1v1 MATCH</div>
            <h2 class="season-heading">JOIN OR WATCH BY CODE</h2>
          </div>
          <button class="hud-btn menu-back-btn" data-om-action="back-home">← BACK</button>
        </div>
        ${this._bannerHtml()}
        <div class="online-join-row">
          <input id="om-join-code" class="online-input online-code-input" type="text" maxlength="12" value="${escapeHtml(this.joinCode)}" placeholder="ENTER 6-CHAR CODE" />
          <button class="season-btn primary" data-om-action="lookup" ${this.loading ? 'disabled' : ''}>FIND MATCH</button>
        </div>
        ${previewHtml}
      `;

      const codeEl = this.rootEl.querySelector('#om-join-code');
      if (codeEl) codeEl.addEventListener('input', () => { this.joinCode = codeEl.value.toUpperCase(); });
      const nameEl = this.rootEl.querySelector('#om-join-name');
      if (nameEl) nameEl.addEventListener('input', () => { this.joinForm.displayName = nameEl.value; });

      this.rootEl.querySelectorAll('[data-om-team]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.joinForm.teamId = btn.dataset.omTeam;
          this.render();
        });
      });
      this.rootEl.querySelectorAll('[data-om-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.omAction;
          if (act === 'back-home') {
            this.view = 'home';
            this.render();
          } else if (act === 'lookup') {
            this._handleLookupMatchCode();
          } else if (act === 'join-play') {
            this._handleJoinAsOpponent();
          } else if (act === 'join-watch') {
            this._handleJoinAsWatcher();
          }
        });
      });
    }

    _syncTopHud(m) {
      if (!m) return;
      const gs = m.game_state || {};
      const role = this._getMyRole(m);
      const isDefViewer = role !== 'watcher' && role !== gs.possession;
      const homeT = this.League.getTeam(m.home_team_id);
      const awayT = m.away_team_id ? this.League.getTeam(m.away_team_id) : null;
      const turnEl = document.getElementById('hud-turn');
      const clockEl = document.getElementById('hud-clock');
      const scoreEl = document.getElementById('hud-score');
      const modeEl = document.getElementById('hud-mode');
      const ord = (d) => (d === 1 ? '1ST' : d === 2 ? '2ND' : d === 3 ? '3RD' : '4TH');
      if (turnEl) {
        turnEl.textContent =
          m.status === 'final'
            ? 'FINAL'
            : m.status === 'waiting'
            ? 'WAITING FOR P2'
            : `${ord(gs.down || 1)} & ${gs.yardsToGo || 10} • ${formatSpot(gs.yardLine, isDefViewer)}`;
      }
      if (clockEl) {
        const q = gs.quarter || 1;
        const isUnderTwoMin =
          m.status === 'active' && (q === 2 || q >= 4) && (gs.clockSec ?? 999) <= 120;
        const qLbl = q <= 4 ? `Q${q}` : 'OT';
        clockEl.classList.remove('hidden', 'stopped', 'running-pulse', 'urgent');
        clockEl.classList.toggle('two-min', isUnderTwoMin);
        clockEl.textContent = isUnderTwoMin
          ? `${qLbl} ${formatClock(gs.clockSec)} • 2M`
          : `${qLbl} ${formatClock(gs.clockSec)}`;
      }
      if (scoreEl) {
        scoreEl.textContent = `${homeT.abbr} ${gs.homeScore || 0} – ${gs.awayScore || 0} ${awayT ? awayT.abbr : 'TBD'}`;
      }
      if (modeEl) {
        modeEl.textContent = `ONLINE 1v1 • ${m.code}`;
      }
    }

    _renderRoom() {
      const m = this.activeMatch;
      if (!m) {
        this.rootEl.innerHTML = `
          <div class="season-topbar">
            <h2 class="season-heading">ONLINE MATCH ROOM</h2>
            <button class="hud-btn menu-back-btn" data-om-action="back-home">← BACK</button>
          </div>
          ${this._bannerHtml()}
        `;
        const b = this.rootEl.querySelector('[data-om-action="back-home"]');
        if (b) b.addEventListener('click', () => this.open(this.onReturnCallback));
        return;
      }

      const role = this._getMyRole(m);
      const gs = m.game_state || {};
      const isDefViewer = role !== 'watcher' && role !== gs.possession;
      const viewerSpot = formatSpot(gs.yardLine, isDefViewer);
      this._syncTopHud(m);
      const homeT = this.League.getTeam(m.home_team_id);
      const awayT = m.away_team_id ? this.League.getTeam(m.away_team_id) : null;
      const isMyTurn = m.status === 'active' && role === gs.possession;
      const offenseName = gs.possession === 'home' ? m.home_name : m.away_name || 'Opponent';
      const downOrd = (d) => (d === 1 ? '1ST' : d === 2 ? '2ND' : d === 3 ? '3RD' : '4TH');

      let actionHtml = '';
      if (m.status === 'waiting') {
        actionHtml = `
          <div class="online-code-banner">
            <div>
              <div class="online-code-label">SHARE THIS CODE OR LINK WITH YOUR OPPONENT / WATCHERS</div>
              <div class="online-code-big">${escapeHtml(m.code)}</div>
            </div>
            <div class="online-top-actions">
              <button class="season-btn primary" data-om-action="share-link">SHARE LINK</button>
              <button class="season-btn" data-om-action="copy-code">COPY CODE</button>
            </div>
          </div>
        `;
      } else if (m.status === 'final') {
        const canRematch = !m.league_game_id && role !== 'watcher' && Boolean(m.away_user_id);
        actionHtml = `
          <div class="online-commish-bar" style="margin-top:0;">
            <span class="online-final-banner">FINAL • ${homeT.abbr} ${gs.homeScore || 0} – ${gs.awayScore || 0} ${awayT ? awayT.abbr : 'AWAY'}</span>
            ${canRematch ? `<button class="season-btn primary" data-om-action="rematch" ${this.loading ? 'disabled' : ''}>⚡ REMATCH</button>` : ''}
          </div>
        `;
      } else if (isMyTurn) {
        actionHtml = `
          <div class="online-clock-banner my-turn">
            <div>
              <div class="online-clock-kicker">IT'S YOUR POSSESSION! (${viewerSpot} • ${downOrd(gs.down || 1)} &amp; ${gs.yardsToGo || 10})</div>
              <div class="online-clock-who">${gs.midDrive ? 'Resume your paused drive!' : 'Take the field for your drive!'}</div>
            </div>
            <div class="online-top-actions">
              <button class="season-btn primary" data-om-action="play-drive">${gs.midDrive ? 'RESUME DRIVE' : 'PLAY YOUR DRIVE'}</button>
              <button class="season-btn" data-om-action="share-link">SHARE LINK</button>
            </div>
          </div>
        `;
      } else {
        actionHtml = `
          <div class="online-clock-banner">
            <div>
              <div class="online-clock-kicker">${role === 'watcher' ? '👁 WATCHING LIVE / ASYNC' : 'GAME PAUSED — WAITING FOR OPPONENT'}</div>
              <div class="online-clock-who">${escapeHtml(offenseName)} — ${downOrd(gs.down || 1)} &amp; ${gs.yardsToGo || 10} at ${viewerSpot}</div>
            </div>
            <button class="season-btn" data-om-action="share-link">SHARE LINK (${escapeHtml(m.code)})</button>
          </div>
        `;
      }

      const lp = m.last_play;
      const replayPanel = lp
        ? `
          <div class="online-replay-card">
            <div class="online-replay-head">
              <div>
                <div class="online-replay-kicker">LAST PLAY • Q${lp.quarter || 1} ${formatClock(lp.clockSec)} • ${escapeHtml(lp.downDist || '')}</div>
                <div class="online-replay-title">${escapeHtml(formatPlayDescription(lp, role))}</div>
              </div>
              <button class="season-btn primary" data-om-action="watch-replay">▶ WATCH LAST PLAY</button>
            </div>
            <canvas id="online-replay-canvas" class="online-replay-canvas"></canvas>
          </div>
        `
        : `<div class="season-slot-empty">No plays recorded yet — once the first snap is played, you can watch the last play right here!</div>`;

      const driveList = Array.isArray(m.drive_summary) ? m.drive_summary : [];
      const driveTotalYds = driveList.reduce((acc, d) => acc + (Number(d.yards) || 0), 0);
      const driveHeaderHtml =
        driveList.length > 0
          ? `<div class="online-drive-header">${gs.midDrive ? 'CURRENT DRIVE' : 'LAST DRIVE'} • ${driveList.length} PLAY${driveList.length === 1 ? '' : 'S'} • ${driveTotalYds >= 0 ? `+${driveTotalYds}` : driveTotalYds} YDS</div>`
          : '';
      const driveRows = driveList
        .slice()
        .reverse()
        .map((d) => {
          const flipRow = Boolean(
            role !== 'watcher' && d.offenseSide && role !== d.offenseSide
          );
          const rowSpot =
            d.startYardLine != null ? formatSpot(d.startYardLine, flipRow) : d.spot || '';
          const rowLabel = d.play ? formatPlayDescription(d.play, role) : d.label || '';
          return `
            <div class="online-draft-feed-row">
              <span class="online-draft-pick-num">${escapeHtml(d.clock || '')}</span>
              <span class="online-draft-feed-team">${escapeHtml(d.downDist || '')} (${escapeHtml(rowSpot)}) — ${escapeHtml(rowLabel)}</span>
              <span class="online-draft-feed-pos">${d.yards > 0 ? `+${d.yards}` : d.yards} YDS</span>
            </div>
          `;
        })
        .join('');

      const computeTeamBox = (turns, st) => {
        const list = Array.isArray(turns) ? turns : [];
        const s = st || {};
        const passAtts = list.filter(
          (t) => t.type === 'COMPLETE' || t.type === 'INCOMPLETE' || t.type === 'INTERCEPTION'
        );
        const comps = passAtts.filter((t) => t.type === 'COMPLETE');
        const ints = list.filter((t) => t.type === 'INTERCEPTION').length;
        const sacks = list.filter((t) => t.type === 'SACK').length;
        const fumbles = list.filter((t) => t.type === 'FUMBLE').length;
        const runs = list.filter((t) => t.type === 'RUN' || t.type === 'FUMBLE');
        const passYds = Number.isFinite(s.playerPassYards)
          ? Math.round(s.playerPassYards)
          : Math.round(comps.reduce((acc, t) => acc + (t.yards || 0), 0));
        const rushYds = Number.isFinite(s.playerRushYards)
          ? Math.round(s.playerRushYards)
          : Math.round(runs.reduce((acc, t) => acc + (t.yards || 0), 0));
        const totalYds = passYds + rushYds;
        const compPct = passAtts.length > 0 ? Math.round((comps.length / passAtts.length) * 100) : 0;
        const rushAvg = runs.length > 0 ? (rushYds / runs.length).toFixed(1) : '0.0';
        const passTds = Number.isFinite(s.playerPassTds)
          ? s.playerPassTds
          : comps.filter((t) => t.isTouchdown).length;
        const rushTds = (s.playerRbTds || 0) + (s.playerQbRushTds || 0) || runs.filter((t) => t.isTouchdown).length;
        return {
          totalYds,
          passYds,
          rushYds,
          comp: comps.length,
          att: passAtts.length,
          compPct,
          passTds,
          rushAtt: runs.length,
          rushAvg,
          rushTds,
          turnovers: ints + fumbles,
          ints,
          fumbles,
          sacks,
          fgMade: s.playerFgMade || 0,
          fgAtt: s.playerFgAtt || 0,
          patMade: s.playerPatMade || 0,
          patAtt: s.playerPatAtt || 0,
        };
      };

      const hBox = computeTeamBox(gs.homeTurnScores, gs.homeStats);
      const aBox = computeTeamBox(gs.awayTurnScores, gs.awayStats);

      const statRow = (label, hText, aText, hNum, aNum, lowerBetter = false) => {
        const hLead = hNum !== aNum && (lowerBetter ? hNum < aNum : hNum > aNum);
        const aLead = hNum !== aNum && (lowerBetter ? aNum < hNum : aNum > hNum);
        return `
          <div class="online-stat-cmp-row">
            <span class="online-stat-cmp-val left ${hLead ? 'lead' : ''}">${escapeHtml(hText)}</span>
            <span class="online-stat-cmp-lbl">${escapeHtml(label)}</span>
            <span class="online-stat-cmp-val right ${aLead ? 'lead' : ''}">${escapeHtml(aText)}</span>
          </div>
        `;
      };

      const statsPanel = `
        <div class="online-stats-cmp-card">
          <div class="online-stats-cmp-head">
            <span>${escapeHtml(m.home_name)} (${homeT.abbr})</span>
            <span class="online-stats-cmp-title">${m.status === 'final' ? 'FINAL TEAM STATS' : 'LIVE TEAM STATS'}</span>
            <span>${awayT ? `${escapeHtml(m.away_name)} (${awayT.abbr})` : 'AWAY'}</span>
          </div>
          ${statRow('TOTAL YARDS', `${hBox.totalYds}`, `${aBox.totalYds}`, hBox.totalYds, aBox.totalYds)}
          ${statRow('PASSING YDS', `${hBox.passYds}`, `${aBox.passYds}`, hBox.passYds, aBox.passYds)}
          ${statRow('COMP / ATT', `${hBox.comp}/${hBox.att} (${hBox.compPct}%)`, `${aBox.comp}/${aBox.att} (${aBox.compPct}%)`, hBox.compPct, aBox.compPct)}
          ${statRow('PASS TDs', `${hBox.passTds}`, `${aBox.passTds}`, hBox.passTds, aBox.passTds)}
          ${statRow('RUSHING', `${hBox.rushAtt} ATT • ${hBox.rushYds} YDS`, `${aBox.rushAtt} ATT • ${aBox.rushYds} YDS`, hBox.rushYds, aBox.rushYds)}
          ${statRow('RUSH AVG', `${hBox.rushAvg} YPC`, `${aBox.rushAvg} YPC`, Number(hBox.rushAvg), Number(aBox.rushAvg))}
          ${statRow('RUSH TDs', `${hBox.rushTds}`, `${aBox.rushTds}`, hBox.rushTds, aBox.rushTds)}
          ${statRow('TURNOVERS', `${hBox.turnovers} (${hBox.ints} INT, ${hBox.fumbles} FUM)`, `${aBox.turnovers} (${aBox.ints} INT, ${aBox.fumbles} FUM)`, hBox.turnovers, aBox.turnovers, true)}
          ${statRow('SACKS TAKEN', `${hBox.sacks}`, `${aBox.sacks}`, hBox.sacks, aBox.sacks, true)}
          ${statRow('FG / XP', `${hBox.fgMade}/${hBox.fgAtt} FG • ${hBox.patMade}/${hBox.patAtt} XP`, `${aBox.fgMade}/${aBox.fgAtt} FG • ${aBox.patMade}/${aBox.patAtt} XP`, hBox.fgMade * 3 + hBox.patMade, aBox.fgMade * 3 + aBox.patMade)}
        </div>
      `;

      const drivePanel = `
        ${driveHeaderHtml}
        <div class="online-draft-feed" style="max-height:260px;">
          ${driveRows || '<div class="season-slot-empty">No drive plays yet.</div>'}
        </div>
      `;

      const renderPips = (n) => {
        const count = Math.max(0, Math.min(3, n ?? 3));
        return Array.from({ length: 3 }, (_, i) => `<span class="online-to-pip ${i < count ? 'on' : ''}"></span>`).join('');
      };

      // 100-yard mini field position strip
      const ballPct = Math.max(2, Math.min(98, Math.round(gs.yardLine || 25)));
      const fdPct = Math.min(100, Math.round((gs.yardLine || 25) + (gs.yardsToGo || 10)));
      const showFd = m.status === 'active' && fdPct < 100;
      const fieldStripHtml =
        m.status === 'active'
          ? `
            <div class="online-field-strip" title="${downOrd(gs.down || 1)} &amp; ${gs.yardsToGo || 10} at ${viewerSpot}">
              <div class="online-fs-ez left">${isDefViewer ? 'OPP' : 'OWN'}</div>
              <div class="online-fs-turf">
                <div class="online-fs-mid">50</div>
                ${showFd ? `<div class="online-fs-fd" style="left:${fdPct}%;"></div>` : ''}
                <div class="online-fs-ball" style="left:${ballPct}%;">🏈</div>
              </div>
              <div class="online-fs-ez right">${isDefViewer ? 'OWN' : 'TD'}</div>
            </div>
          `
          : '';

      this.rootEl.innerHTML = `
        <div class="season-topbar">
          <div>
            <div class="season-kicker">CODE ${escapeHtml(m.code)} • ${role === 'watcher' ? '👁 WATCHING' : 'ASYNC 1v1'}</div>
            <h2 class="season-heading">${homeT.abbr} vs ${awayT.abbr}</h2>
          </div>
          <div class="online-top-actions">
            <button class="hud-btn" data-om-action="refresh-room">REFRESH</button>
            <button class="hud-btn menu-back-btn" data-om-action="back-list">← BACK</button>
          </div>
        </div>
        <div class="online-scorebug">
          <div class="online-scorebug-main">
            <div class="online-sb-side compact ${gs.possession === 'home' ? 'has-ball' : ''}">
              ${this.League.getTeamLogoSvg(homeT.id, 30)}
              <div class="online-sb-info">
                <div class="online-sb-name">${escapeHtml(m.home_name)} (${homeT.abbr}) ${gs.possession === 'home' ? '🏈' : ''}</div>
                <div class="online-to-pips" title="Timeouts remaining">${renderPips(gs.homeTimeouts)}</div>
              </div>
              <div class="online-sb-score">${gs.homeScore || 0}</div>
            </div>
            <div class="online-scorebug-clock">
              ${(() => {
                const q = gs.quarter || 1;
                const isUnder2 =
                  m.status === 'active' && (q === 2 || q >= 4) && (gs.clockSec ?? 999) <= 120;
                const qLbl = q <= 4 ? `Q${q}` : 'OT';
                const badge = isUnder2
                  ? `<div class="online-twomin-badge">UNDER 2:00 • ${q === 2 ? 'HALF' : 'GAME'}</div>`
                  : '';
                return `
                  <div class="online-sb-qtr ${isUnder2 ? 'two-min' : ''}">${m.status === 'final' ? 'FINAL' : `${qLbl} ${formatClock(gs.clockSec)}`}</div>
                  ${badge}
                  <div class="online-sb-down">${m.status === 'active' ? `${downOrd(gs.down || 1)} &amp; ${gs.yardsToGo || 10} • ${viewerSpot}` : m.status.toUpperCase()}</div>
                `;
              })()}
            </div>
            <div class="online-sb-side compact ${gs.possession === 'away' ? 'has-ball' : ''}">
              <div class="online-sb-score">${gs.awayScore || 0}</div>
              <div class="online-sb-info right">
                <div class="online-sb-name">${gs.possession === 'away' ? '🏈 ' : ''}${awayT ? `${escapeHtml(m.away_name)} (${awayT.abbr})` : 'WAITING...'}</div>
                <div class="online-to-pips right" title="Timeouts remaining">${renderPips(gs.awayTimeouts)}</div>
              </div>
              ${awayT ? this.League.getTeamLogoSvg(awayT.id, 30) : ''}
            </div>
          </div>
          ${fieldStripHtml}
        </div>
        ${this._bannerHtml()}
        ${actionHtml}
        <div class="season-tabs" style="margin-top:10px;">
          <button class="season-tab ${this.roomTab === 'replay' ? 'active' : ''}" data-om-tab="replay">LAST PLAY</button>
          <button class="season-tab ${this.roomTab === 'drive' ? 'active' : ''}" data-om-tab="drive">DRIVE (${(m.drive_summary || []).length})</button>
          <button class="season-tab ${this.roomTab === 'stats' ? 'active' : ''}" data-om-tab="stats">TEAM STATS</button>
        </div>
        ${this.roomTab === 'replay' ? replayPanel : this.roomTab === 'drive' ? drivePanel : statsPanel}
      `;

      // Auto-render the static/animated last play preview when on replay tab
      if (this.roomTab === 'replay' && lp) {
        requestAnimationFrame(() => this._playLastPlayReplay(lp, role));
      }

      this.rootEl.querySelectorAll('[data-om-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.roomTab = btn.dataset.omTab;
          this.render();
        });
      });

      this.rootEl.querySelectorAll('[data-om-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.omAction;
          if (act === 'back-list') {
            if (typeof this.onReturnCallback === 'function') {
              this.closeToMenu();
            } else {
              this.open(null);
            }
          } else if (act === 'refresh-room') {
            this._openMatchById(m.id);
          } else if (act === 'play-drive') {
            this._launchMyDrive();
          } else if (act === 'watch-replay') {
            this._playLastPlayReplay(lp, role);
          } else if (act === 'rematch') {
            this._handleRematch();
          } else if (act === 'share-link') {
            this._shareMatchLink(m.code);
          } else if (act === 'copy-code') {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(m.code).then(() => {
                this._setStatus(`Copied match code ${m.code}!`);
                this.render();
              }).catch(() => {});
            }
          }
        });
      });
    }
  }

  global.QBOnlineMatch = {
    OnlineMatchController,
  };
})(window);
